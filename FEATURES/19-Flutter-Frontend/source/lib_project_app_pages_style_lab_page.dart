import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// A native WebKitGTK 4.1 overlay in the same Linux CashFlow window.
/// HTML is compiled from the real Tailwind + Sass project, not reimplemented
/// with Flutter lookalike widgets.
class StyleLabPage extends StatefulWidget {
  const StyleLabPage({super.key});

  @override
  State<StyleLabPage> createState() => _StyleLabPageState();
}

class _StyleLabPageState extends State<StyleLabPage> {
  static const _channel = MethodChannel('cashflow/style_lab');
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _open());
  }

  Future<void> _open() async {
    try {
      await _channel.invokeMethod<void>('show');
      if (mounted) setState(() => _error = null);
    } on PlatformException catch (e) {
      if (mounted) setState(() => _error = '${e.code}: ${e.message}');
    } on MissingPluginException {
      if (mounted) {
        setState(() => _error =
            'Native Style Lab is available in the Linux desktop build only.');
      }
    }
  }

  Future<void> _hide() async {
    try {
      await _channel.invokeMethod<void>('hide');
    } catch (_) {
      // The channel may already be disposed when the app is closing.
    }
  }

  @override
  void dispose() {
    _hide();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tailwind CSS + Sass Style Lab')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.web, size: 58),
              const SizedBox(height: 14),
              const Text('Real Tailwind CSS + Sass web page',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 12),
              if (_error != null) ...[
                SelectableText(_error!, textAlign: TextAlign.center),
                const SizedBox(height: 12),
              ],
              FilledButton.icon(
                onPressed: _open,
                icon: const Icon(Icons.open_in_full),
                label: const Text('Open Style Lab in CashFlow'),
              ),
              const SizedBox(height: 8),
              const Text('Use the Close button in Style Lab to return here.',
                  textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}
