insert into public.campus_locations (
  canonical_name,
  alternate_names,
  category,
  subcategory,
  latitude,
  longitude,
  address,
  locality,
  location_scope,
  description,
  verification_status,
  source_references,
  osm_type,
  osm_id,
  is_active,
  reviewer_note
)
values
  (
    'Donald E. U. Ekong Library',
    array['Donald Ekong Library'],
    'university_building',
    'library',
    4.9044198,
    6.9208247,
    'University of Port Harcourt, Choba',
    'Choba',
    'on_campus',
    'University library.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/relation/9324151'),
      jsonb_build_object('source', 'UNIPORT', 'url', 'https://www.uniport.edu.ng/library/'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Donald+Ekong+Library+University+of+Port+Harcourt')
    ),
    'relation',
    '9324151',
    true,
    'Seeded from the OSM relation coordinates after cross-checking the name against UNIPORT and Google Maps.'
  ),
  (
    'Institute of Petroleum and Energy Studies',
    array['Institute of Petroleum Studies'],
    'university_building',
    'institute',
    4.8940715,
    6.9158749,
    'East-West Road, Choba',
    'Choba',
    'on_campus',
    'UNIPORT institute; current name verified on its official site.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/way/501513118'),
      jsonb_build_object('source', 'Institute of Petroleum and Energy Studies', 'url', 'https://ipes.uniport.edu.ng/'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Institute+of+Petroleum+and+Energy+Studies+University+of+Port+Harcourt')
    ),
    'way',
    '501513118',
    true,
    'Coordinates come from OSM. The official IPES site confirms the current name; the OSM feature uses the former Institute of Petroleum Studies name.'
  ),
  (
    'University of Port Harcourt Teaching Hospital',
    array[]::text[],
    'pharmacy_health',
    'teaching hospital',
    4.8987921,
    6.9285179,
    'Aluu Drive, Alakahia',
    'Alakahia',
    'off_campus',
    'University teaching hospital near the UNIPORT campus.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/relation/11844236'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=University+of+Port+Harcourt+Teaching+Hospital+Rivers+State')
    ),
    'relation',
    '11844236',
    true,
    'Coordinates come from the OSM relation. Google Maps confirms the institution name; similarly named results elsewhere were excluded.'
  ),
  (
    'Choba Market',
    array[]::text[],
    'public_landmark',
    'market',
    4.8894311,
    6.9005526,
    'Choba',
    'Choba',
    'off_campus',
    'Market landmark in Choba.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/node/5375675036'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Choba+Market+Rivers+State')
    ),
    'node',
    '5375675036',
    true,
    'One named OSM marketplace point selected. Nearby same-name features were not merged or added as extra pins because their identity is unclear.'
  ),
  (
    'Alakahia',
    array['Alakohia'],
    'public_landmark',
    'settlement',
    4.885583,
    6.9259167,
    'Alakahia, Rivers State',
    'Alakahia',
    'off_campus',
    'Settlement landmark; Alakohia is a common spelling variant.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/node/501514587'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Alakahia+Rivers+State')
    ),
    'node',
    '501514587',
    true,
    'Coordinates come from the named OSM settlement node; Google Maps confirms the Alakahia place name and common Alakohia spelling.'
  ),
  (
    'Mandela Block A',
    array[]::text[],
    'hostel_accommodation',
    'student hostel',
    4.9007413,
    6.9228701,
    'University of Port Harcourt, Choba',
    'Choba',
    'on_campus',
    'Student hostel block.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/way/1418184364'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+A+University+of+Port+Harcourt')
    ),
    'way',
    '1418184364',
    true,
    'OSM building identity and coordinates cross-checked against the campus hostel listing in Google Maps.'
  ),
  (
    'Mandela Block C',
    array[]::text[],
    'hostel_accommodation',
    'student hostel',
    4.900285,
    6.9236719,
    'University of Port Harcourt, Choba',
    'Choba',
    'on_campus',
    'Student hostel block.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/way/1418184366'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+C+University+of+Port+Harcourt')
    ),
    'way',
    '1418184366',
    true,
    'OSM building identity and coordinates cross-checked against the campus hostel listing in Google Maps.'
  ),
  (
    'Mandela Block D',
    array[]::text[],
    'hostel_accommodation',
    'student hostel',
    4.9001898,
    6.9241427,
    'University of Port Harcourt, Choba',
    'Choba',
    'on_campus',
    'Student hostel block.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/way/1418184367'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Nelson+Mandela+Hall+D+University+of+Port+Harcourt')
    ),
    'way',
    '1418184367',
    true,
    'OSM building identity and coordinates cross-checked against the campus hostel listing in Google Maps.'
  ),
  (
    'Goodluck Jonathan Hostel',
    array[]::text[],
    'hostel_accommodation',
    'student hostel',
    4.9035632,
    6.9184685,
    'Aluu Drive, Alakahia',
    'Choba',
    'on_campus',
    'Student hostel at the University of Port Harcourt.',
    'verified',
    jsonb_build_array(
      jsonb_build_object('source', 'OpenStreetMap', 'url', 'https://www.openstreetmap.org/relation/9324177'),
      jsonb_build_object('source', 'Google Maps name cross-check', 'url', 'https://www.google.com/maps/search/?api=1&query=Goodluck+Jonathan+Hostel+University+of+Port+Harcourt')
    ),
    'relation',
    '9324177',
    true,
    'Coordinates come from the OSM relation and the hostel name is independently listed in Google Maps.'
  )
on conflict do nothing;
