# ১৮. GraphQL query ও mutation

**কী করবে:** GraphQL-এ নিরাপদ query ও mutation কাজ করে।

**পরীক্ষার ধাপ:**
```bash
cd ~/lab/CashFlow-CI/backend &&
npm ci &&
node --test --test-name-pattern=GraphQL server.test.js
```

**যাচাই হয়:**
- JWT ছাড়া request reject হয়।
- Query নিজের transaction-এর data ফেরত দেয়।
- Mutation rating আপডেট করে।
