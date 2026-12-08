# CashFlow শিক্ষক PDF ও viva

এই তালিকা MASTER ZIP-এর `HANDOFF/Mobile Apps.pdf` থেকে তৈরি। শিক্ষকের তালিকায় ২৪ নম্বর অতিরিক্ত শর্তের বিবরণ এখনও TBD। “কোড আছে” মানে সংশ্লিষ্ট সোর্স দেখা হয়েছে। কোনো বাহ্যিক সার্ভিসের বাস্তব ডেমো আলাদাভাবে উল্লেখ করা হয়েছে।

| PDF | ফিচার ও viva-তে দেখানোর জায়গা | অবস্থা |
| --- | --- | --- |
| 1 | `ER Diagram.pdf`, `docs/ERD.md` এবং `backend/server.js`-এর `createApiServer()` টেবিল ও সম্পর্ক | `docs/CashFlow_ERD.pdf`-এ নয়টি টেবিলের vector ERD আছে |
| 2–3, 7 | `TransactionFeatures._listenForEvents()` ও `_refresh()` দেখান। Backend-এর `publish()` থেকে SSE বার্তা আসে। একই অ্যাকাউন্ট দুই উইন্ডোতে খুলে comment, like/dislike ও star rating দিন। | REST persistence ও account scope টেস্ট পাস। দুই উইন্ডোতে SSE ডেমো বাকি |
| 4 | `AuthPage._onUsernameChanged()` ৫০০ ms debounce দিয়ে `AuthService.checkUsername()` ব্যবহার করে | কোড আছে |
| 5 | `AuthService.sendEmailOtp()` ও `verifyEmailOtp()` ইমেইল OTP ব্যবহার করে। | রেজিস্ট্রেশনের verified-email শর্ত test fixture দিয়ে চলে। `AuthPage._verifyPhone()` ও `createPhoneVerification()` দিয়ে Twilio SMS flow যোগ হয়েছে। ফোন OTP mock backend test পাস। বাস্তব SMTP ও Twilio delivery বাকি |
| 6, 8, 14 | `TransactionsPage._saveTransaction()`, `_loadTransactions()`, `_pickDate()`। Form, category, paginator এবং Flutter date picker দেখান। | পেজিনেশন, ফিল্টার ও transaction CRUD ব্যাকএন্ড টেস্ট পাস |
| 9 | `EmbeddedVideo.play()` একটি direct MP4 URL media_kit-এ দেয়। | কোড আছে। বাস্তব playback বাকি। YouTube URL সরাসরি সমর্থিত নয় |
| 10 | `EmbeddedMap.search()` এবং `EmbeddedMap.build()`-এ OpenStreetMap ও embedded Flutter map | কোড আছে। Style Lab-এ আলাদা embedded OpenStreetMap iframe যোগ হয়েছে। বাহ্যিক tiles ও iframe loading live পরীক্ষা বাকি |
| 11, 21 | `AuthService.login()`, `authHeaders()`, `logout()` এবং `CashFlowApp`। Flutter UI লগইন থেকে Transactions-এ যায়। | ব্যাকএন্ডে login ও JWT-protected routes টেস্ট পাস |
| 12 | `ExpensePredictor.predict()` মাসভিত্তিক ডেটা দিয়ে slope fit করে। | Dart-এ on-device ordinary least squares। TensorFlow Lite মডেল ব্যবহৃত হয়নি। চূড়ান্ত গ্রহণযোগ্যতা শিক্ষক নির্ধারণ করবেন |
| 13 | `TransactionFeatures._upload()` থেকে backend `receiveAttachment()` ও Cloudinary upload | configuration-missing test পাস। আসল Cloudinary upload বাকি |
| 15 | Style Lab-এর `animateChart()`-এ `window.gsap.from()`। Reporting period বদলালে bar animation দেখান। | অফলাইন GSAP 3.13.0 asset-এ যুক্ত। Flutter-এর নিজস্ব counter animation-ও আছে |
| 16 | `StyleLabPage._open()` method channel দিয়ে WebKitGTK Style Lab দেখায় | Linux WebKit-এ compiled dashboard ও reporting-period filter যাচাই করা হয়েছে |
| 17 | Git commit history এবং `.github/workflows/backend-tests.yml` | স্থানীয় commit আছে। GitHub remote sync যাচাই বাকি |
| 18–19 | `backend/server.js`-এর `graphSchema`, `handler()`, ও `graphql()` call। REST route ও GraphQL mutation দেখান। | GraphQL auth/scope/mutation ও REST regression টেস্ট পাস |
| 20 | **Save Crystal Reports data (.xml)** এবং XML থেকে Windows SDK export। [Crystal Reports guide](crystal-reports/README.md) | XML schema ও typed import যাচাই হয়েছে। Crystal designer-এ `.rpt` তৈরি এবং SAP দিয়ে PDF export বাকি |
| 22 | GitHub Actions workflow-তে Flutter test, backend test ও Docker health check আছে | Hosted GitHub Actions run ও Docker smoke test বাকি |
| 23 | `AdvancedFeaturesPage.askAi()` থেকে `handleFeatureRoute()` OpenAI-তে request করে | mock provider test পাস। আসল key দিয়ে live request বাকি |

## Advanced Features viva

1. **Navigation** — `lib/project/app_pages/transactions_page.dart`-এ `OutlinedButton.icon` চাপলে `Navigator.of(context).push<void>()` দিয়ে `AdvancedFeaturesPage` খোলে। Back করলে একই Transactions route-এ ফেরে।
2. **Data** — `backend/feature_routes.js`-এর `getUserId()` JWT যাচাই করে। `getRows()` SQL-এ user ID filter করে। `monthly()` মাসে মাসে খরচ যোগ করে। চার-পাঁচ মাসের demo transaction দিন। গত তিনটি সম্পূর্ণ মাসে transaction রাখুন।
3. **Training** — `lib/project/app_services/expense_predictor.dart`-এ মাসের index হল `year * 12 + month`। `predict()` covariance ÷ variance দিয়ে slope fit করে এবং পরের মাসের index-এ prediction করে। অসম্পূর্ণ চলতি মাস ও ভবিষ্যৎ মাস বাদ যায়। লেনদেন না থাকা মাসের জন্য কৃত্রিম শূন্য ধরা হয় না। API মাসিক ইনপুট দেয়, Flutter নিজে model fit ও inference করে।
4. **Report** — `AdvancedFeaturesPage.refresh()` মাসের report total দেখায়। `copyCsv()` CSV clipboard-এ আনে। `saveCrystalData()` একই মাসের authenticated XML সেভ করে। Windows-এ Crystal PDF তৈরির ধাপ [Crystal Reports guide](crystal-reports/README.md)-এ আছে।
5. **AI** — Demo account-এ সাধারণ বাজেট প্রশ্ন দিন। `AdvancedFeaturesPage.askAi()` → `POST /api/feature/ai`। ব্যাকএন্ড API key ব্যবহার করে। JSON-এ প্রশ্ন ও মোট হিসাব যায়। transaction description বা নাম পাঠানো হয় না, যদি ব্যবহারকারী নিজের প্রশ্নে সেগুলো না লেখেন। Live প্রশ্নের জন্য `OPENAI_API_KEY` দরকার।
6. **CI এবং container** — workflow-তে `npm ci` ও `npm test` দেখান। Docker image-এ non-root process এবং `/data` volume ব্যবহার হয়।

## Git-এ পরিবর্তন নেওয়া

প্যাচগুলো MASTER ZIP-এর সোর্সের উপর তৈরি। নিজের Linux repo-তে আগে `git status --short` দিয়ে পরিবর্তন দেখুন এবং বর্তমান ফাইলের backup রাখুন। MASTER ZIP-এর সংস্করণের সঙ্গে মিল থাকা একটি আলাদা branch-এ ক্রমানুসারে `git am /path/to/patches/*.patch` চালান। `backend/server.js` যদি GitHub branch-এ না থাকে, প্রকাশের আগে নিজের MASTER কপির ফাইল ও তার history আলাদাভাবে review করুন। `.env`, database, API key এবং private demo data GitHub-এ দেবেন না।

## পরীক্ষার রেকর্ড

- Node.js 24-এ `npm test` সম্পূর্ণ পাস। আগের যাচাইয়ে ১৪টি টেস্টে REST, GraphQL, account-scoped reports এবং mock AI provider ছিল।
- Flutter 3.50.1-এ ৫টি Flutter টেস্ট পাস। Navigation ও model-এর calendar-gap, insufficient-history এবং negative-forecast tests অন্তর্ভুক্ত।
- একই Flutter SDK-তে `flutter analyze`-এ ৮টি Material import deprecation info এসেছে। Error বা warning আসেনি। SDK compatibility বজায় রাখতে এই handoff-এ app-wide Material migration করা হয়নি।
- GitHub API/Git access-এর জন্য authenticated remote session পাওয়া যায়নি। স্থানীয় commits থেকে তৈরি Git patches MASTER-এর matching copy-তে প্রযোজ্য।
- এই build-এ Linux runner source একই রাখা হয়েছে। Headless Linux-এ WebKitGTK, Xvfb এবং PulseAudio null sink দিয়ে অ্যাপ চালানো হয়েছে।
- Linux UI-তে demo account login, Transactions-এর দৃশ্যমান Advanced features বাটন ও Advanced Features পেজ যাচাই করা হয়েছে। Fixture-এ 500.00 forecast এবং নভেম্বর ২০২৬ রিপোর্টে 400 expense দেখা গেছে। CSV কপি করার confirmation এবং Back navigation দেখা গেছে।
- Linux WebKit-এর Style Lab-এ dashboard খুলে reporting period বদলে chart দেখা হয়েছে। HTML-এর দুইটি inline script parse হয়েছে এবং bundled GSAP 3.13.0 load হয়েছে। [GSAP লাইসেন্স](https://gsap.com/standard-license/)
