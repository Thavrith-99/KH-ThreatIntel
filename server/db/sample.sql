-- Made-up reports for trying the dashboard on this computer. Never load this on a real server.
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE s (kind text, value text, category text, app text, days int[]);
INSERT INTO s VALUES
  ('link', 'https://aba-bank-verify.example/login', 'bank', 'telegram', '{0,0,0,0,0,1,1,1,1,2,2,5}'),
  ('message', 'Please vote for my niece. Telegram will send you a code, forward it to me.', 'account', 'telegram', '{0,0,0,1,1,2,3,3,4,6,8}'),
  ('file', 'Salary_Schedule.pdf.exe', 'file', 'telegram', '{1,1,2,4,7,9,9,12}'),
  ('message', 'ការងារក្រៅម៉ោង រកចំណូលបាន 50 ដុល្លារក្នុងមួយថ្ងៃ', 'job', 'facebook', '{0,1,2,2,3,5,6,8,10,13}'),
  ('telegram', 't.me/aba_free_gift_sample', 'bank', 'telegram', '{2,3,3,6}'),
  ('link', 'https://news-site.example/story', 'other', 'facebook', '{3}');
INSERT INTO khti.item (kind, value, value_hash, language, created_day)
  SELECT kind, value, sha256(convert_to('sample' || value, 'UTF8')),
         CASE WHEN value ~ '[ក-៿]' THEN 'km' ELSE 'en' END,
         khti.today() - (SELECT max(d) FROM unnest(days) d)
  FROM s;
INSERT INTO khti.report (item_id, category, source_app, day)
  SELECT i.id, s.category, s.app, khti.today() - d
  FROM s JOIN khti.item i USING (value), unnest(s.days) d;
COMMIT;
