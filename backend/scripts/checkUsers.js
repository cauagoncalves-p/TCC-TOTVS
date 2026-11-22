const Database = require('better-sqlite3');
const db = new Database('c:/Users/cauag/Downloads/Totvs/backend/data/totvs_rh.db');
const users = db.prepare("SELECT Id, Name, Email, Role FROM Users WHERE Role IN ('gestor','rh') LIMIT 10").all();
console.log(JSON.stringify(users, null, 2));
db.close();
