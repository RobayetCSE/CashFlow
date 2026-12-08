import 'dart:async';
import 'package:flutter/material.dart';

import '../app_services/auth_service.dart';
import 'transactions_page.dart';

class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final _formKey = GlobalKey<FormState>();

  final _usernameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _otpController = TextEditingController();

  bool _otpSent = false;
  bool _emailVerified = false;
  bool _isSendingOtp = false;
  bool _isVerifyingOtp = false;
  String? _otpMessage;

  Timer? _usernameTimer;

  bool _isLogin = true;
  bool _isLoading = false;
  bool _isCheckingUsername = false;
  bool? _usernameAvailable;

  String? _usernameMessage;
  String? _error;

  @override
  void dispose() {
    _usernameTimer?.cancel();
    _usernameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  void _onUsernameChanged(String value) {
    _usernameTimer?.cancel();

    final username = value.trim();

    setState(() {
      _usernameAvailable = null;
      _usernameMessage = null;
      _isCheckingUsername = false;
    });

    if (username.length < 3) return;

    setState(() {
      _isCheckingUsername = true;
      _usernameMessage = 'Checking username...';
    });

    _usernameTimer = Timer(const Duration(milliseconds: 500), () async {
      try {
        final result = await AuthService.checkUsername(username);

        if (!mounted || _usernameController.text.trim() != username) {
          return;
        }

        setState(() {
          _isCheckingUsername = false;
          _usernameAvailable = result['available'] == true;
          _usernameMessage = result['message'] ??
              (_usernameAvailable!
                  ? 'Username available'
                  : 'Username already taken');
        });
      } catch (e) {
        if (!mounted || _usernameController.text.trim() != username) {
          return;
        }

        setState(() {
          _isCheckingUsername = false;
          _usernameAvailable = null;
          _usernameMessage = 'Could not check username. Try again.';
        });
      }
    });
  }


  void _onEmailChanged(String value) {
    if (_otpSent || _emailVerified) {
      setState(() {
        _otpSent = false;
        _emailVerified = false;
        _otpMessage = null;
        _otpController.clear();
      });
    }
  }

  Future<void> _sendOtp() async {
    final email = _emailController.text.trim();

    if (!RegExp(r'^[^@]+@[^@]+\.[^@]+$').hasMatch(email)) {
      setState(() => _otpMessage = 'Enter a valid email first.');
      return;
    }

    setState(() {
      _isSendingOtp = true;
      _otpMessage = null;
      _error = null;
    });

    try {
      final result = await AuthService.sendEmailOtp(email);
      if (!mounted) return;

      setState(() {
        _otpSent = true;
        _emailVerified = false;
        _otpController.clear();
        _otpMessage = result['message'] ?? 'OTP sent. Check your email.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _otpMessage = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _isSendingOtp = false);
    }
  }

  Future<void> _verifyOtp() async {
    final otp = _otpController.text.trim();

    if (!RegExp(r'^\d{6}$').hasMatch(otp)) {
      setState(() => _otpMessage = 'Enter the six-digit OTP.');
      return;
    }

    setState(() {
      _isVerifyingOtp = true;
      _otpMessage = null;
    });

    try {
      final result = await AuthService.verifyEmailOtp(
        _emailController.text.trim(),
        otp,
      );

      if (!mounted) return;

      setState(() {
        _emailVerified = true;
        _otpMessage = result['message'] ?? 'Email verified successfully!';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _otpMessage = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _isVerifyingOtp = false);
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    if (!_isLogin && !_emailVerified) {
      setState(() {
        _error = 'Please verify your email before registering.';
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      if (!_isLogin) {
        final username = _usernameController.text.trim();

        final result = await AuthService.checkUsername(username);

        if (result['available'] != true) {
          throw Exception(result['message'] ?? 'Username is unavailable');
        }

        await AuthService.register(
          username,
          _emailController.text.trim(),
          _passwordController.text,
        );
      }

      await AuthService.login(
        _emailController.text.trim(),
        _passwordController.text,
      );

      if (!mounted) return;

      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => const TransactionsPage(),
        ),
      );
    } catch (e) {
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(
                  Icons.account_balance_wallet,
                  size: 65,
                  color: Color(0xFF176B5B),
                ),
                const SizedBox(height: 16),
                const Text(
                  'CashFlow',
                  style: TextStyle(
                    fontSize: 30,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  _isLogin
                      ? 'Login to your account'
                      : 'Create your account',
                ),
                const SizedBox(height: 30),

                if (!_isLogin) ...[
                  TextFormField(
                    controller: _usernameController,
                    onChanged: _onUsernameChanged,
                    decoration: InputDecoration(
                      labelText: 'Username',
                      border: const OutlineInputBorder(),
                      prefixIcon: const Icon(Icons.person),
                      suffixIcon: _isCheckingUsername
                          ? const Padding(
                              padding: EdgeInsets.all(12),
                              child: SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              ),
                            )
                          : _usernameAvailable == true
                              ? const Icon(
                                  Icons.check_circle,
                                  color: Colors.green,
                                )
                              : _usernameAvailable == false
                                  ? const Icon(
                                      Icons.cancel,
                                      color: Colors.red,
                                    )
                                  : null,
                      helperText: _usernameMessage,
                      helperStyle: TextStyle(
                        color: _usernameAvailable == true
                            ? Colors.green
                            : _usernameAvailable == false
                                ? Colors.red
                                : null,
                      ),
                    ),
                    validator: (value) {
                      if (value == null || value.trim().length < 3) {
                        return 'Username must be at least 3 characters';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 16),
                ],

                TextFormField(
                  controller: _emailController,
                  onChanged: _onEmailChanged,
                  keyboardType: _isLogin
                      ? TextInputType.text
                      : TextInputType.emailAddress,
                  decoration: InputDecoration(
                    labelText: _isLogin ? 'Email or Username' : 'Email',
                    border: const OutlineInputBorder(),
                    prefixIcon: Icon(_isLogin ? Icons.person : Icons.email),
                  ),
                  validator: (value) {
                    if (value == null || value.trim().isEmpty) {
                      return _isLogin
                          ? 'Enter your email or username'
                          : 'Enter a valid email';
                    }
                    if (!_isLogin &&
                        !RegExp(r'^[^@]+@[^@]+\.[^@]+$')
                            .hasMatch(value.trim())) {
                      return 'Enter a valid email';
                    }
                    return null;
                  },
                ),


                const SizedBox(height: 16),

                TextFormField(
                  controller: _passwordController,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Password',
                    border: OutlineInputBorder(),
                    prefixIcon: Icon(Icons.lock),
                  ),
                  validator: (value) {
                    if (value == null || value.length < 6) {
                      return 'Password must be at least 6 characters';
                    }
                    return null;
                  },
                ),

                const SizedBox(height: 16),

                if (!_isLogin) ...[
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: (_isSendingOtp || _isLoading || _emailVerified)
                          ? null
                          : _sendOtp,
                      child: _isSendingOtp
                          ? const CircularProgressIndicator()
                          : Text(_otpSent ? 'Resend OTP' : 'Send OTP'),
                    ),
                  ),
                  if (_otpSent) ...[
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _otpController,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      decoration: const InputDecoration(
                        labelText: 'Enter 6-digit OTP',
                        border: OutlineInputBorder(),
                        counterText: '',
                      ),
                    ),
                    ElevatedButton(
                      onPressed: (_isVerifyingOtp ||
                              _emailVerified ||
                              _isLoading)
                          ? null
                          : _verifyOtp,
                      child: _isVerifyingOtp
                          ? const CircularProgressIndicator()
                          : const Text('Verify OTP'),
                    ),
                  ],
                  if (_otpMessage != null)
                    Padding(
                      padding: const EdgeInsets.all(8),
                      child: Text(
                        _otpMessage!,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: _emailVerified ? Colors.green : Colors.orange,
                        ),
                      ),
                    ),
                ],

                if (_error != null) ...[
                  const SizedBox(height: 16),
                  Text(
                    _error!,
                    style: const TextStyle(color: Colors.red),
                    textAlign: TextAlign.center,
                  ),
                ],

                const SizedBox(height: 24),

                SizedBox(
                  width: double.infinity,
                  height: 50,
                  child: ElevatedButton(
                    onPressed: _isLoading ? null : _submit,
                    child: _isLoading
                        ? const CircularProgressIndicator()
                        : Text(_isLogin ? 'Login' : 'Register'),
                  ),
                ),

                TextButton(
                  onPressed: _isLoading
                      ? null
                      : () {
                          _usernameTimer?.cancel();
                          setState(() {
                            _isLogin = !_isLogin;
                            _error = null;
                            _usernameAvailable = null;
                            _usernameMessage = null;
                            _isCheckingUsername = false;
                            _otpSent = false;
                            _emailVerified = false;
                            _otpMessage = null;
                            _otpController.clear();
                          });
                        },
                  child: Text(
                    _isLogin
                        ? "Don't have an account? Register"
                        : 'Already have an account? Login',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
