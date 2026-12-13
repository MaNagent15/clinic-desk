-- Adds the foot surgeon and the hallux valgus procedure to an already loaded demo database. Safe to run twice.
-- Slots are copied from Dr. A. Rahimi's future slots (same times, urgent holds included).
INSERT INTO staff (name, role, areas)
SELECT 'Dr. A. Mehrvar', 'surgeon', '{foot,ankle}'
WHERE NOT EXISTS (SELECT 1 FROM staff WHERE name = 'Dr. A. Mehrvar');

INSERT INTO procedures (id, name) VALUES ('hallux_valgus', 'Hallux valgus correction')
ON CONFLICT (id) DO NOTHING;

INSERT INTO slots (provider_id, starts_at, minutes, kind, release_at)
SELECT m.id, s.starts_at, s.minutes, s.kind, s.release_at
FROM slots s
JOIN staff r ON r.id = s.provider_id AND r.name = 'Dr. A. Rahimi'
CROSS JOIN (SELECT id FROM staff WHERE name = 'Dr. A. Mehrvar') m
WHERE s.starts_at > now()
ON CONFLICT (provider_id, starts_at) DO NOTHING;
