# ১১. JWT login ও logout

**কী করবে:** Token-ভিত্তিক login ও logout, এবং token ছাড়া protected API বন্ধ থাকে।

**পরীক্ষার ধাপ:**
1. ভুল password দিয়ে login চেষ্টা করো।
2. ঠিক password দিলে Dashboard খুলবে।
3. Logout করলে Login screen-এ ফিরবে।

**Terminal-এ দেখানো:**
```bash
curl -sS -o /dev/null -w 'Without JWT: HTTP %{http_code}\n' \
  http://localhost:3000/api/transactions
```
Token ছাড়া HTTP **401** ফেরত আসবে।
