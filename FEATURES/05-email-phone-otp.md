# ৫. Email ও phone OTP

**কী করবে:** Registration-এ email ও phone দুটোই OTP দিয়ে যাচাই হয়।

**পরীক্ষার ধাপ:**
1. নতুন demo account-এর registration-এ email code যাচাই করো।
2. Phone ধাপ এলে `+880…` ফরম্যাটে নিজের নম্বর দিয়ে **Send SMS code** চাপো।
3. ভুল code দিলে error দেখাবে।
4. ঠিক code দিলে "Phone verified" এবং registration সফল হবে।

**পাস হবে যখন:** দুটো OTP-ই কাজ করে।

**নোট:** Live SMS-এর জন্য Twilio config লাগবে।
