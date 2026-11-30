CREATE TABLE IF NOT EXISTS book (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT,
  year INTEGER,
  pages INTEGER,
  read INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO book (id, title, author, year, pages, read) VALUES
  (1, 'The Master and Margarita', 'Mikhail Bulgakov', 1967, 384, 1),
  (2, 'The Bridge on the Drina', 'Ivo Andrić', 1945, 314, 1),
  (3, 'Dictionary of the Khazars', 'Milorad Pavić', 1984, 338, 0);
