import 'dart:convert';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:http/http.dart' as http;

// ============================================
// EMBEDDED MAP - OPENSTREETMAP
// ============================================

class EmbeddedMap extends StatefulWidget {
  const EmbeddedMap({super.key});

  @override
  State<EmbeddedMap> createState() => _EmbeddedMapState();
}

class _EmbeddedMapState extends State<EmbeddedMap> {
  final query = TextEditingController();
  final controller = MapController();

  LatLng center = const LatLng(22.3569, 91.7832);

  bool searching = false;
  String? error;

  @override
  void dispose() {
    query.dispose();
    controller.dispose();
    super.dispose();
  }

  Future<void> search() async {
    final q = query.text.trim();

    if (q.isEmpty) return;

    setState(() {
      searching = true;
      error = null;
    });

    try {
      final uri = Uri.https(
        'nominatim.openstreetmap.org',
        '/search',
        {
          'q': q,
          'format': 'json',
          'limit': '1',
        },
      );

      final response = await http.get(
        uri,
        headers: {
          'User-Agent':
              'CashFlow-Student-Demo/1.0 (educational map search)',
          'Accept': 'application/json',
        },
      ).timeout(const Duration(seconds: 12));

      if (response.statusCode != 200) {
        throw Exception(
          'Search HTTP ${response.statusCode}',
        );
      }

      final results =
          jsonDecode(response.body) as List<dynamic>;

      if (results.isEmpty) {
        throw Exception('No matching location');
      }

      final point = LatLng(
        double.parse(results.first['lat'].toString()),
        double.parse(results.first['lon'].toString()),
      );

      if (!mounted) return;

      setState(() {
        center = point;
      });

      controller.move(point, 13);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = e.toString();
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          searching = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Embedded Map (OpenStreetMap)',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.bold,
          ),
        ),

        const SizedBox(height: 10),

        Row(
          children: [
            Expanded(
              child: TextField(
                controller: query,
                decoration: const InputDecoration(
                  hintText: 'Find a city or address',
                  border: OutlineInputBorder(),
                ),
              ),
            ),

            IconButton(
              onPressed: searching ? null : search,
              icon: const Icon(Icons.search),
              tooltip: 'Find location',
            ),
          ],
        ),

        if (searching)
          const LinearProgressIndicator(),

        if (error != null)
          Text(
            error!,
            style: const TextStyle(
              color: Colors.red,
            ),
          ),

        const SizedBox(height: 10),

        SizedBox(
          height: 245,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: FlutterMap(
              mapController: controller,
              options: MapOptions(
                initialCenter: center,
                initialZoom: 11,
              ),
              children: [
                TileLayer(
                  urlTemplate:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName:
                      'com.cashflow.student',
                ),

                MarkerLayer(
                  markers: [
                    Marker(
                      point: center,
                      width: 45,
                      height: 45,
                      child: const Icon(
                        Icons.location_pin,
                        color: Colors.red,
                        size: 40,
                      ),
                    ),
                  ],
                ),

                const RichAttributionWidget(
                  attributions: [
                    TextSourceAttribution(
                      'OpenStreetMap contributors',
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

// ============================================
// EMBEDDED VIDEO PLAYER - LINUX
// ============================================

class EmbeddedVideo extends StatefulWidget {
  const EmbeddedVideo({super.key});

  @override
  State<EmbeddedVideo> createState() =>
      _EmbeddedVideoState();
}

class _EmbeddedVideoState extends State<EmbeddedVideo> {
  final TextEditingController link =
      TextEditingController();

  late final Player player = Player();

  // Software rendering for Linux compatibility.
  late final VideoController video = VideoController(
    player,
    configuration: const VideoControllerConfiguration(
      enableHardwareAcceleration: false,
    ),
  );

  StreamSubscription<bool>? playingSubscription;
  StreamSubscription<Duration>? positionSubscription;
  StreamSubscription<Duration>? durationSubscription;

  String? error;

  bool loading = false;
  bool isPlaying = false;

  Duration currentPosition = Duration.zero;
  Duration videoDuration = Duration.zero;

  @override
  void initState() {
    super.initState();

    playingSubscription =
        player.stream.playing.listen((value) {
      if (!mounted) return;

      setState(() {
        isPlaying = value;
      });
    });

    positionSubscription =
        player.stream.position.listen((value) {
      if (!mounted) return;

      setState(() {
        currentPosition = value;
      });
    });

    durationSubscription =
        player.stream.duration.listen((value) {
      if (!mounted) return;

      setState(() {
        videoDuration = value;
      });
    });
  }

  Future<void> play() async {
    final input = link.text.trim();

    final uri = Uri.tryParse(input);

    if (uri == null ||
        !['http', 'https'].contains(uri.scheme) ||
        uri.host.isEmpty) {
      setState(() {
        error = 'Please enter a valid video URL';
      });
      return;
    }

    final host = uri.host.toLowerCase();

    if (host == 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host == 'youtu.be' ||
        host.endsWith('.youtu.be')) {
      setState(() {
        error =
            'YouTube URLs cannot play directly. '
            'Please use a direct MP4 video URL.';
      });
      return;
    }

    setState(() {
      loading = true;
      error = null;
      currentPosition = Duration.zero;
      videoDuration = Duration.zero;
    });

    try {
      debugPrint(
        'CASHFLOW VIDEO URL: ${uri.toString()}',
      );

      // Stop previously playing video.
      await player.stop();

      // Open the selected video.
      await player.open(
        Media(uri.toString()),
        play: true,
      );

      debugPrint('VIDEO OPEN COMPLETED');

      // Give the player time to read metadata.
      await Future.delayed(
        const Duration(seconds: 2),
      );

      debugPrint(
        'VIDEO PLAYING: ${player.state.playing}',
      );

      debugPrint(
        'VIDEO BUFFERING: ${player.state.buffering}',
      );

      debugPrint(
        'VIDEO DURATION: ${player.state.duration}',
      );

      debugPrint(
        'VIDEO POSITION: ${player.state.position}',
      );
    } catch (e) {
      debugPrint('VIDEO ERROR: $e');

      if (mounted) {
        setState(() {
          error = 'Unable to play video: $e';
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          loading = false;
        });
      }
    }
  }

  @override
  void dispose() {
    playingSubscription?.cancel();
    positionSubscription?.cancel();
    durationSubscription?.cancel();

    link.dispose();
    player.dispose();

    super.dispose();
  }

  String formatDuration(Duration duration) {
    final minutes =
        duration.inMinutes.remainder(60);

    final seconds =
        duration.inSeconds.remainder(60);

    return '${minutes.toString().padLeft(2, '0')}:'
        '${seconds.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Embedded Video Player',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.bold,
          ),
        ),

        const SizedBox(height: 12),

        TextField(
          controller: link,
          decoration: const InputDecoration(
            labelText: 'Video URL',
            hintText:
                'https://example.com/video.mp4',
            border: OutlineInputBorder(),
          ),
        ),

        const SizedBox(height: 12),

        FilledButton.icon(
          onPressed: loading ? null : play,
          icon: const Icon(
            Icons.play_arrow,
          ),
          label: const Text('Play Video'),
        ),

        if (loading)
          const Padding(
            padding: EdgeInsets.all(8),
            child: LinearProgressIndicator(),
          ),

        if (error != null)
          Padding(
            padding: const EdgeInsets.all(8),
            child: Text(
              error!,
              style: const TextStyle(
                color: Colors.red,
              ),
            ),
          ),

        const SizedBox(height: 12),

        AspectRatio(
          aspectRatio: 16 / 9,
          child: Video(
            controller: video,
            controls: AdaptiveVideoControls,
          ),
        ),

        const SizedBox(height: 10),

        Text(
          isPlaying
              ? 'Status: Playing'
              : 'Status: Paused / Stopped',
        ),

        const SizedBox(height: 5),

        Text(
          'Position: ${formatDuration(currentPosition)}'
          ' / ${formatDuration(videoDuration)}',
        ),
      ],
    );
  }
}