# CashFlow · শিক্ষকের PDF ধরে একে একে পরীক্ষা

## প্রস্তুতি

পূর্ণ project ZIP extract করে তার `CashFlow` ফোল্ডারে `node run-demo.cjs` চালান। প্রস্তুত source ও commit history সঙ্গে আছে। টার্মিনালে দেখানো অস্থায়ী `demo` login দিয়ে sample data খুলুন। Node.js 24, Flutter এবং Linux desktop dependencies-এর তালিকা [README-তে](../README.md) আছে। পুরোনো SQLite database নিয়ে migration পরীক্ষা করতে তার backup-এর একটি কপি ব্যবহার করুন।

### পুনঃযাচাইয়ের ফল

- ২৩টি নির্দিষ্ট requirement-এর মধ্যে ২২টির implementation আছে। SMTP, Twilio, Cloudinary ও OpenAI-এর provider flow test-এ mock দিয়ে যাচাই করা হয়েছে। বাস্তব provider demo-র জন্য সংশ্লিষ্ট credentials লাগে।
- ২০ নম্বরের Crystal data export ও Windows SDK bridge প্রস্তুত। আসল SAP `.rpt` এবং Crystal-generated PDF তৈরি বাকি।
- ২৪ নম্বর মূল PDF-এ `TBD` হিসেবে রাখা হয়েছে।

### নিজের account ও live provider দিয়ে চালানো

টার্মিনাল ১-এ backend চালান।

```bash
cd ~/lab/CashFlow/backend
npm ci
npm test
npm start
```

`backend/.env`-এ `JWT_SECRET` এবং যে সার্ভিসের live test করবেন তার credentials দিন। এরপর backend restart করুন। Twilio SMS demo-র জন্য Twilio Verify service-এর account SID, auth token ও service SID দিন। `CASHFLOW_REQUIRE_PHONE_VERIFICATION=1` দিলে Twilio config অনুপস্থিত থাকলেও registration email থেকে SMS ধাপে আটকে থাকবে। নতুন SMS flow পরীক্ষায় নিজের অনুমোদিত নম্বর ব্যবহার করুন। পূর্বের account দিয়ে login স্বাভাবিকভাবে করা যায়।

টার্মিনাল ২-এ Flutter চালান।

```bash
cd ~/lab/CashFlow
flutter pub get
flutter analyze
flutter test
flutter run -d linux
```

## ১–২৪ নম্বরের checklist

| # | কীভাবে পরীক্ষা করবেন | কী দেখলে পাস |
| --- | --- | --- |
| 1. ERD | `docs/CashFlow_ERD.pdf` খুলে zoom করুন ও `server.js`-এর schema-র সঙ্গে মিলান। | লেখা selectable, zoom-এ ধারালো। নতুন `verified_phones` ও transaction social টেবিলসহ ৯টি টেবিল আছে। |
| 2. Comment | একই demo account ও transaction দুই অ্যাপ উইন্ডোতে খুলুন। একটি থেকে comment দিন। | অন্য উইন্ডোতে refresh ছাড়াই comment আসে। Backend SSE টেস্ট এই event যাচাই করে। |
| 3. Like/dislike | একই দুই উইন্ডোতে Like চাপুন, এরপর Dislike চাপুন। | অন্য উইন্ডোর count আপডেট হয়। Like সরলে Dislike ১ হয়। |
| 4. Username | Register-এ আগে ব্যবহৃত username লিখুন। তারপর একটি নতুন username লিখুন। | টাইপ থামার পর availability বদলায়। পেজ reload লাগে না। |
| 5. Email ও phone OTP | Register-এ email OTP দিয়ে verify করুন। তারপর `+880…` ফরম্যাটে নিজের ফোন দিন। **Send SMS code** চাপুন। আগে ভুল code, পরে ঠিক code দিন। | ভুল code-এ error। সঠিক code-এ **Phone verified**। এরপর নতুন account register হয়। Twilio test-এ mock provider ব্যবহৃত হয়েছে। |
| 6. Form ও dropdown | Amount ও Description লিখুন, Type-এ Income বাছুন। পরে Expense বাছুন। | দুই type-এ উপযুক্ত category আসে এবং valid data save হয়। |
| 7. Rating | একটি transaction details-এ পাঁচ তারার মধ্যে চারটি দিন। | average/count আপডেট হয়। অন্য উইন্ডোও rating event পায়। |
| 8. Pagination | ১১ বা তার বেশি transaction রাখুন, list-এ Next চাপুন। | পরের পেজে ভিন্ন রেকর্ড আসে। |
| 9. Embedded MP4 | Transaction details-এর video player-এ আগে থেকে দেওয়া MDN MP4-এর জন্য Play চাপুন। | অ্যাপের ভেতরে video চলে। Pause ও time progression দেখা যায়। |
| 10. Embedded map | Transaction details-এ OSM map খুলুন। iframe দেখাতে **Style Lab**-এর নিচে **Load OpenStreetMap** চাপুন। | অ্যাপের ভেতরে Chattogram-এর iframe map দেখা যায়। tiles-এর জন্য ইন্টারনেট লাগে। |
| 11. JWT | ভুল password, তারপর ঠিক password দিয়ে login করুন। শেষে logout করুন। | ভুল credentials rejected হয়। ঠিক credentials-এ Transactions আসে এবং logout Login-এ ফেরায়। |
| 12. ML | নতুন demo account-এ আগের তিন **সম্পূর্ণ** মাসে যথাক্রমে 100, 200, 300 expense দিন। এই মাসের partial record থাকলেও চলবে। Advanced Features খুলুন। | পরের মাসের forecast 500.00 হয়। Dart-এর `ExpensePredictor.predict()` চালায়। শিক্ষক equivalence গ্রহণ করছেন কি না নিশ্চিত করুন। |
| 13. Upload | Cloudinary config দিয়ে transaction details থেকে একটি ছবি upload করুন এবং প্রদর্শিত attachment খুলুন। | Upload সফল হয়, ছবির preview অ্যাপের ভেতরে দেখা যায়, reload-এ attachment থাকে। |
| 14. DatePicker | Transaction form-এর Date field থেকে আগের দিনের তারিখ বাছুন ও save করুন। | বাছা তারিখ form ও transaction row-তে মেলে। |
| 15. GSAP | Style Lab-এ reporting period বদলান। Chart কাছে রেখে bars দেখুন। | `animateChart()` bars চালায়। OS-এর reduced-motion mode চালু থাকলে animation বাদ যায়। |
| 16. Sass/Tailwind | Style Lab খুলুন। **Apply filter** বা HTML filter controls ব্যবহার করুন। | compiled design render হয় ও controls কাজ করে। |
| 17. Git | `git log --oneline -8` চালান। | Navigation, CI, SMS ও অন্যান্য পরিবর্তনের আলাদা commits দেখা যায়। |
| 18. GraphQL | `backend/server.test.js`-এর GraphQL test দেখুন। `docs/API.md` দেখে JWT-সহ query ও mutation চালান। | নিজের data ফেরে, mutation DB-তে টিকে এবং token ছাড়া request rejected হয়। |
| 19. REST | `curl -fsS http://localhost:3000/api/health` চালান। এরপর app থেকে add/edit/delete করুন। | Health OK এবং transaction operations persist হয়। |
| 20. Crystal Reports | Advanced Features থেকে মাস বেছে **Save Crystal Reports data (.xml)** চাপুন। Windows-এ `docs/crystal-reports/README.md` ধরে `.rpt` বানিয়ে SDK script-এ XML দিন। নির্দিষ্ট totals মিলাতে bundled sample CSV দিয়ে script চালান। | Crystal-generated sample PDF-এ ৩টি row, income 20,000, expense 1,500.50 ও balance 18,499.50। |
| 21. Flutter | `flutter run -d linux` থেকে Login, Transactions ও Advanced Features ঘুরে দেখুন। | পেজ ও Back navigation ঠিকমতো কাজ করে। |
| 22. Docker/CI | README-এর Docker build/run চালান অথবা GitHub Actions-এর `flutter-tests`, `backend-tests` ও `backend-container` jobs খুলুন। | Container থেকে `/api/health` HTTP 200, অথবা তিনটি GitHub job সবুজ। |
| 23. Generative AI | `OPENAI_API_KEY` দিয়ে backend restart করুন। Advanced Features-এ “How can I reduce food spending?” পাঠান। | live answer আসে। Mock test provider request/response যাচাই করে। |
| 24. TBD | শিক্ষকের পরবর্তী ঘোষণা দেখুন। | বর্তমানে PDF-এ পরীক্ষা করার মতো চূড়ান্ত শর্ত নেই। |

[Direct MP4 test file (MDN)](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4)

[Twilio Verify setup](https://www.twilio.com/docs/verify/api)

## এখনো live যাচাই দরকার

- বাস্তব SMS ও email OTP, Cloudinary ছবি, OpenAI response, external map tiles ও video playback।
- Windows Crystal designer-এ আসল `.rpt` তৈরি এবং SAP runtime থেকে export। XSD, sample CSV এবং SDK export script প্রস্তুত আছে।
- GitHub-এ authenticated push ও hosted CI, অথবা নিজের Ubuntu-তে Docker smoke test।
