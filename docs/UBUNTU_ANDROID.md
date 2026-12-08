# CashFlow on Ubuntu and Android

## Keep the same account

Leave the original CashFlow backend running on the computer. Confirm `curl -fsS http://127.0.0.1:3000/api/health` returns `status: ok`. Both frontends connect to this process and use its existing SQLite data. Log in on Android with the same account as on Ubuntu.

## Save XML on Ubuntu

Open **Transactions → Advanced features → Monthly Transaction Report**. Set the month, then press **Save Crystal Reports data (.xml)**. The app saves to the system Downloads location and displays the full path. If a file already exists, the new export gets a numeric suffix. The XML is the data input for [SAP Crystal Reports](crystal-reports/README.md).

## Connect an Android phone by USB

1. Enable USB debugging on the phone, connect it, unlock it, and accept the debugging prompt. `adb devices` should list it as `device`.
2. Run `adb reverse tcp:3000 tcp:3000` to forward the phone's localhost port to the computer. If more than one device is attached, use `adb -s DEVICE_ID reverse tcp:3000 tcp:3000`.
3. From the patched CashFlow directory run `flutter pub get` and `flutter run -d DEVICE_ID --dart-define=API_BASE_URL=http://127.0.0.1:3000/api`. A supplied debug APK with that API URL can instead be installed with `adb install -r PATH_TO_APK`.
4. Log in and open **Transactions → Advanced features**. Tap a transaction to open comments, reactions, star rating, cloud files, video and map. The transaction menu also provides Edit and Delete. **Style Lab** opens the Tailwind/Sass and GSAP dashboard inside the app. Android's system save dialog handles the report XML.

Keep the backend running and the phone connected during the USB demo. Repeat `adb reverse tcp:3000 tcp:3000` after disconnecting and reconnecting. The real provider demos still use credentials configured in the computer's backend. Docker, GitHub Actions and SAP Crystal PDF generation are demonstrated in their respective tools.
