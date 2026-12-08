import 'dart:async';
import 'dart:convert';
import 'dart:io' show Platform, Process;

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter/services.dart';

import '../app_services/auth_service.dart';
import 'embedded_media.dart';
import 'style_lab_page.dart';

/// Transaction detail tools: cloud receipts, comments, live reactions and ratings.
/// Polling every 3 seconds supports Linux and does not require a WebSocket package.
class TransactionFeatures extends StatefulWidget {
  const TransactionFeatures(
      {super.key, required this.transactionId, required this.title});
  final int transactionId;
  final String title;

  @override
  State<TransactionFeatures> createState() => _TransactionFeaturesState();
}

class _TransactionFeaturesState extends State<TransactionFeatures> {
  final _comment = TextEditingController();
  final _video = TextEditingController();
  final _mapQuery = TextEditingController();
  Timer? _timer;
  final http.Client _eventsClient = http.Client();

  bool _closing = false;
  bool _eventStreamActive = false;
  List<dynamic> comments = [];
  List<dynamic> attachments = [];
  Map<String, dynamic> stats = {};
  bool busy = false;
  bool refreshing = false;
  String? error;

  String get base => '$apiBaseUrl/transactions/${widget.transactionId}';

  @override
  void initState() {
    super.initState();
    _refresh();
    // Push events are the primary update mechanism; periodic refresh is a
    // fallback for reconnects and temporarily unavailable streams.
    _timer = Timer.periodic(const Duration(seconds: 12), (_) => _refresh());
    _listenForEvents();
  }

  @override
  void dispose() {
    _closing = true;
    _eventsClient.close();
    _timer?.cancel();
    _comment.dispose();
    _video.dispose();
    _mapQuery.dispose();
    super.dispose();
  }

  Future<Map<String, dynamic>> request(String suffix,
      {String method = 'GET', Map<String, dynamic>? body}) async {
    final uri = Uri.parse('$base/$suffix');
    final headers = await AuthService.authHeaders();
    final http.Response r;
    if (method == 'POST') {
      r = await http
          .post(uri, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 12));
    } else if (method == 'PUT') {
      r = await http
          .put(uri, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 12));
    } else {
      r = await http
          .get(uri, headers: headers)
          .timeout(const Duration(seconds: 12));
    }
    Map<String, dynamic> result;
    try {
      result = jsonDecode(r.body) as Map<String, dynamic>;
    } catch (_) {
      throw Exception(
          'HTTP ${r.statusCode} returned an invalid response from $uri');
    }
    if (r.statusCode >= 400) {
      throw Exception(
          'HTTP ${r.statusCode}: ${result['error'] ?? 'Request failed'} ($suffix)');
    }
    return result;
  }

  Future<void> _listenForEvents() async {
    while (!_closing) {
      try {
        final token = await AuthService.getToken();
        if (_closing) return;
        final request = http.Request('GET', Uri.parse('$base/events'));
        if (token != null) request.headers['Authorization'] = 'Bearer $token';
        final response = await _eventsClient.send(request);
        if (response.statusCode != 200) {
          throw Exception('Live events returned HTTP ${response.statusCode}');
        }
        _eventStreamActive = true;
        await for (final line in response.stream
            .transform(utf8.decoder)
            .transform(const LineSplitter())) {
          if (_closing) return;
          if (line.startsWith('data: ')) {
            // Each new comment, reaction, or rating emits a server event.
            await _refresh();
          }
        }
      } catch (_) {
        // If the network disconnects, the regular refresh keeps working.
      } finally {
        _eventStreamActive = false;
      }
      if (!_closing) await Future<void>.delayed(const Duration(seconds: 3));
    }
  }

  Future<void> _refresh() async {
    if (refreshing) return;
    refreshing = true;
    try {
      final responses = await Future.wait([
        request('comments'),
        request('reactions'),
        request('attachments'),
      ]);
      if (!mounted) return;
      setState(() {
        comments = responses[0]['data'] as List<dynamic>;
        stats = responses[1]['data'] as Map<String, dynamic>;
        attachments = responses[2]['data'] as List<dynamic>;
        error = null;
      });
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      refreshing = false;
    }
  }

  Future<void> _act(Future<void> Function() callback) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await callback();
      await _refresh();
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _upload() async {
    final picked = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
        withData: true);
    if (picked == null || picked.files.isEmpty) return;
    final file = picked.files.single;
    if (file.size > 5 * 1024 * 1024) {
      throw Exception('Maximum file size is 5 MB');
    }
    final req = http.MultipartRequest('POST', Uri.parse('$base/attachments'));
    final token = await AuthService.getToken();
    if (token != null) req.headers['Authorization'] = 'Bearer $token';
    final ext = file.extension?.toLowerCase();
    final mime = switch (ext) {
      'jpg' || 'jpeg' => MediaType('image', 'jpeg'),
      'png' => MediaType('image', 'png'),
      'webp' => MediaType('image', 'webp'),
      'pdf' => MediaType('application', 'pdf'),
      _ => throw Exception('Unsupported file type'),
    };
    if (file.bytes != null) {
      req.files.add(http.MultipartFile.fromBytes('file', file.bytes!,
          filename: file.name, contentType: mime));
    } else if (file.path != null) {
      req.files.add(await http.MultipartFile.fromPath('file', file.path!,
          filename: file.name, contentType: mime));
    } else {
      throw Exception('Unable to read selected file');
    }
    final response = await http.Response.fromStream(await req.send());
    if (response.statusCode >= 400) {
      String message = response.body;
      try {
        message = (jsonDecode(response.body) as Map<String, dynamic>)['error']
                ?.toString() ??
            message;
      } catch (_) {}
      throw Exception('Upload failed (HTTP ${response.statusCode}): $message');
    }
  }

  Future<void> _openLink(String value) async {
    final uri = Uri.tryParse(value.trim());
    if (uri == null ||
        !['http', 'https'].contains(uri.scheme) ||
        uri.host.isEmpty) {
      throw Exception('Enter a valid http:// or https:// link');
    }
    // Linux desktop can lack a registered url_launcher handler. Try the
    // Flutter launcher first; then the desktop opener and offer copy fallback.
    try {
      if (await launchUrl(uri, mode: LaunchMode.platformDefault)) return;
    } catch (_) {/* try the OS launcher below */}
    if (Platform.isLinux) {
      try {
        final p = await Process.run('xdg-open', [uri.toString()]);
        if (p.exitCode == 0) return;
      } catch (_) {/* show the link below */}
    }
    await Clipboard.setData(ClipboardData(text: uri.toString()));
    throw Exception(
        'Could not open browser. Link copied; paste it into Firefox/Chrome: $uri');
  }

  @override
  Widget build(BuildContext context) {
    final likes = stats['likes'] ?? 0;
    final dislikes = stats['dislikes'] ?? 0;
    final reaction = stats['myReaction'] ?? 0;
    final stars = stats['myRating'] ?? 0;
    return Scaffold(
      appBar: AppBar(title: Text('Details: ${widget.title}')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: FilledButton.icon(
              icon: const Icon(Icons.palette_outlined),
              label: const Text('Tailwind CSS + Sass Style Lab'),
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const StyleLabPage(),
                ),
              ),
            ),
          ),
        ),
        if (error != null)
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: SelectableText(error!,
                      style: const TextStyle(color: Colors.red)))),
        Card(
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Live feedback',
                          style: TextStyle(
                              fontSize: 18, fontWeight: FontWeight.bold)),
                      Row(children: [
                        AnimatedScale(
                          scale: reaction == 1 ? 1.25 : 1.0,
                          duration: const Duration(milliseconds: 350),
                          curve: Curves.elasticOut,
                          child: IconButton(
                            tooltip: 'Like',
                            color: reaction == 1 ? Colors.green.shade700 : null,
                            onPressed: busy
                                ? null
                                : () => _act(() async {
                                      await request('reactions',
                                          method: 'PUT',
                                          body: {
                                            'reaction': reaction == 1 ? 0 : 1
                                          });
                                    }),
                            icon: Icon(reaction == 1
                                ? Icons.thumb_up
                                : Icons.thumb_up_outlined),
                          ),
                        ),
                        _AnimatedCount(value: likes, label: 'likes'),
                        AnimatedScale(
                          scale: reaction == -1 ? 1.25 : 1.0,
                          duration: const Duration(milliseconds: 350),
                          curve: Curves.elasticOut,
                          child: IconButton(
                            tooltip: 'Dislike',
                            color: reaction == -1 ? Colors.red.shade700 : null,
                            onPressed: busy
                                ? null
                                : () => _act(() async {
                                      await request('reactions',
                                          method: 'PUT',
                                          body: {
                                            'reaction': reaction == -1 ? 0 : -1
                                          });
                                    }),
                            icon: Icon(reaction == -1
                                ? Icons.thumb_down
                                : Icons.thumb_down_outlined),
                          ),
                        ),
                        _AnimatedCount(value: dislikes, label: 'dislikes'),
                      ]),
                      Text(
                          'Rating: ${stats['averageRating'] ?? 0} / 5 (${stats['ratingCount'] ?? 0} votes)'),
                      Wrap(
                          children: List.generate(
                              5,
                              (index) => TweenAnimationBuilder<double>(
                                    // A new key restarts the animation each time this star fills/unfills.
                                    key: ValueKey(
                                        'rating-star-$index-${index < stars}'),
                                    tween: Tween<double>(begin: 0.35, end: 1.0),
                                    duration: const Duration(milliseconds: 850),
                                    curve: Curves.elasticOut,
                                    builder: (context, scale, child) =>
                                        Transform.scale(
                                      scale: scale,
                                      child: child,
                                    ),
                                    child: IconButton(
                                      iconSize: 36,
                                      tooltip: 'Rate ${index + 1} stars',
                                      icon: Icon(
                                          index < stars
                                              ? Icons.star
                                              : Icons.star_border,
                                          color: index < stars
                                              ? Colors.amber
                                              : Colors.grey),
                                      onPressed: busy
                                          ? null
                                          : () => _act(() async {
                                                await request('rating',
                                                    method: 'PUT',
                                                    body: {'stars': index + 1});
                                              }),
                                    ),
                                  ))),
                    ]))),
        Card(
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                          _eventStreamActive
                              ? 'Comments (live)'
                              : 'Comments (refreshing)',
                          style: TextStyle(
                              fontSize: 18, fontWeight: FontWeight.bold)),
                      for (final item in comments)
                        ListTile(
                            dense: true,
                            title:
                                Text('${item['username']}: ${item['message']}'),
                            subtitle: Text('${item['created_at']}')),
                      TextField(
                          controller: _comment,
                          maxLength: 1000,
                          decoration: const InputDecoration(
                              hintText: 'Write a comment')),
                      FilledButton.icon(
                          onPressed: busy
                              ? null
                              : () => _act(() async {
                                    if (_comment.text.trim().isEmpty) {
                                      throw Exception(
                                          'Please write a comment first');
                                    }
                                    await request('comments',
                                        method: 'POST',
                                        body: {
                                          'message': _comment.text.trim()
                                        });
                                    _comment.clear();
                                  }),
                          icon: const Icon(Icons.send),
                          label: const Text('Post comment')),
                    ]))),
        Card(
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Cloud files (Cloudinary)',
                          style: TextStyle(
                              fontSize: 18, fontWeight: FontWeight.bold)),
                      for (final file in attachments)
                        ListTile(
                            leading: const Icon(Icons.attach_file),
                            title: Text('${file['original_filename']}'),
                            trailing: const Icon(Icons.open_in_new),
                            onTap: () =>
                                _act(() => _openLink('${file['secure_url']}'))),
                      FilledButton.icon(
                          onPressed: busy ? null : () => _act(_upload),
                          icon: const Icon(Icons.cloud_upload_outlined),
                          label: const Text('Upload image or PDF')),
                    ]))),
        Card(
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(children: [
                  const EmbeddedVideo(),
                  const SizedBox(height: 14),
                  const EmbeddedMap(),
                  const Text('Open full map in browser',
                      style:
                          TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                  TextField(
                      controller: _mapQuery,
                      decoration: const InputDecoration(
                          hintText: 'Search location, e.g. Chattogram')),
                  OutlinedButton.icon(
                      onPressed: busy
                          ? null
                          : () => _act(() => _openLink(
                              'https://www.openstreetmap.org/search?query=${Uri.encodeComponent(_mapQuery.text.trim().isEmpty ? 'Chattogram' : _mapQuery.text.trim())}')),
                      icon: const Icon(Icons.map),
                      label: const Text('View on OpenStreetMap')),
                ]))),
      ]),
    );
  }
}

/// Slide-and-fade transition demonstrates animation distinctly from selected colors.
class _AnimatedCount extends StatelessWidget {
  const _AnimatedCount({required this.value, required this.label});
  final dynamic value;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
        label: '$label: $value',
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 420),
          switchInCurve: Curves.easeOutCubic,
          switchOutCurve: Curves.easeInCubic,
          transitionBuilder: (child, animation) => SlideTransition(
            position:
                Tween<Offset>(begin: const Offset(0, 0.65), end: Offset.zero)
                    .animate(animation),
            child: FadeTransition(opacity: animation, child: child),
          ),
          child: Padding(
            key: ValueKey<String>('$label-$value'),
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: Text('$value',
                style:
                    const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
          ),
        ),
      );
}
