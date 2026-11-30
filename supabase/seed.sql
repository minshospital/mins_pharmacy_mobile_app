-- Local development seed. Loaded by `supabase db reset`. Fake data only.
-- Gives the proforma builder something to search before the real pharmacy API is connected.

insert into public.settings (key, value) values
  ('delivery_fee_paise', '3000'),
  ('min_order_paise', '20000'),
  ('delivery_pincodes', '["600001", "600002", "600003"]')
on conflict (key) do nothing;

insert into public.medicines_cache (id, name, mrp_paise, gst_rate_percent, schedule) values
  ('seed-para-500', 'Paracetamol 500 mg (10 tablets)', 3050, 12, 'OTC'),
  ('seed-amox-500', 'Amoxicillin 500 mg (10 capsules)', 11200, 12, 'H'),
  ('seed-azith-500', 'Azithromycin 500 mg (3 tablets)', 7150, 12, 'H'),
  ('seed-metf-500', 'Metformin 500 mg (15 tablets)', 2400, 12, 'H'),
  ('seed-cetri-10', 'Cetirizine 10 mg (10 tablets)', 1800, 12, 'OTC'),
  ('seed-alpra-05', 'Alprazolam 0.5 mg (10 tablets)', 4500, 12, 'H1'),
  ('seed-ors', 'ORS sachet 21 g', 2100, 5, 'OTC'),
  ('seed-schedx', 'Schedule X test item', 9900, 12, 'X')
on conflict (id) do nothing;

insert into public.stock_cache (medicine_id, batch, quantity, expiry) values
  ('seed-para-500', 'PB01', 120, '2028-03'),
  ('seed-amox-500', 'AM01', 6, '2027-01'),
  ('seed-azith-500', 'AZ01', 0, '2028-06'),
  ('seed-metf-500', 'MF01', 40, '2028-09'),
  ('seed-metf-500', 'MF00', 10, '2025-01'),
  ('seed-cetri-10', 'CT01', 25, '2027-12'),
  ('seed-alpra-05', 'AL01', 8, '2028-02'),
  ('seed-ors', 'OR01', 60, '2027-08'),
  ('seed-schedx', 'SX01', 5, '2028-01')
on conflict (medicine_id, batch) do nothing;
