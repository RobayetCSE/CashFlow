# Demo Checklist

Use this quick checklist in front of the teacher.

1. ERD: Show the schema in `docs/ERD.md` and mention the actual tables created by `backend/server.js`.
2. Git history: Run `git log --oneline --graph --all` to show the project has real local commit history.
3. Modern frontend: Start the app with Flutter and show the dashboard with summary cards and form controls.
4. REST API: Start the backend and call `http://localhost:3000/api/health`.
5. Form controls: Fill the amount, description, date, type, and category fields.
6. Pagination: Show the Previous/Next controls and note that data comes from the API, not a fixed list.

Suggested demo flow:

```bash
cd backend
npm start
```

Open a second terminal:

```bash
cd /home/ronok/lab/CashFlow
flutter run -d web-server --web-port 8080
```

Then in the browser:

- open `http://localhost:8080`
- verify summary cards update
- add an expense or income record
- use the filter dropdown
- click Previous/Next to view pagination
- confirm the entry appears in the transaction list
