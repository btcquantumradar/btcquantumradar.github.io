CREATE TABLE quantum_pleas (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  count INTEGER NOT NULL CHECK (count >= 0)
);
INSERT INTO quantum_pleas (id, count) VALUES (1, 0);
