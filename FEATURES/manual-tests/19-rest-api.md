# ১৯. REST API

**কী করবে:** Health check এবং transaction CRUD।

**পরীক্ষার ধাপ:**
```bash
curl -fsS http://localhost:3000/api/health
```
Output: `{"status":"ok","service":"CashFlow API"}`

এরপর app থেকে একটি demo transaction **add → edit → delete** করে list-এ পরিবর্তন দেখাও।
