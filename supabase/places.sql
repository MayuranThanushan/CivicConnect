-- Starting data. Positions are approximate centres used to open the map; they are not legal boundaries.
-- Deadlines and priorities are starting guesses that an administrator can change in the app.
insert into app.districts (id, name, name_si, name_ta, lat, lng) values
  ('colombo', 'Colombo', 'කොළඹ', 'கொழும்பு', 6.90, 79.95), ('gampaha', 'Gampaha', 'ගම්පහ', 'கம்பஹா', 7.13, 80.01), ('kalutara', 'Kalutara', 'කළුතර', 'களுத்துறை', 6.58, 80.09),
  ('kandy', 'Kandy', 'මහනුවර', 'கண்டி', 7.29, 80.68), ('matale', 'Matale', 'මාතලේ', 'மாத்தளை', 7.66, 80.68), ('nuwara_eliya', 'Nuwara Eliya', 'නුවරඑළිය', 'நுவரெலியா', 7.00, 80.72),
  ('galle', 'Galle', 'ගාල්ල', 'காலி', 6.18, 80.23), ('matara', 'Matara', 'මාතර', 'மாத்தறை', 6.10, 80.52), ('hambantota', 'Hambantota', 'හම්බන්තොට', 'அம்பாந்தோட்டை', 6.23, 81.06),
  ('jaffna', 'Jaffna', 'යාපනය', 'யாழ்ப்பாணம்', 9.68, 80.05), ('kilinochchi', 'Kilinochchi', 'කිලිනොච්චිය', 'கிளிநொச்சி', 9.39, 80.38), ('mannar', 'Mannar', 'මන්නාරම', 'மன்னார்', 8.90, 80.03),
  ('vavuniya', 'Vavuniya', 'වවුනියාව', 'வவுனியா', 8.79, 80.50), ('mullaitivu', 'Mullaitivu', 'මුලතිව්', 'முல்லைத்தீவு', 9.18, 80.65), ('batticaloa', 'Batticaloa', 'මඩකලපුව', 'மட்டக்களப்பு', 7.80, 81.50),
  ('ampara', 'Ampara', 'අම්පාර', 'அம்பாறை', 7.20, 81.55), ('trincomalee', 'Trincomalee', 'ත්‍රිකුණාමලය', 'திருகோணமலை', 8.55, 81.10), ('kurunegala', 'Kurunegala', 'කුරුණෑගල', 'குருநாகல்', 7.60, 80.25),
  ('puttalam', 'Puttalam', 'පුත්තලම', 'புத்தளம்', 7.95, 79.95), ('anuradhapura', 'Anuradhapura', 'අනුරාධපුරය', 'அனுராதபுரம்', 8.33, 80.50), ('polonnaruwa', 'Polonnaruwa', 'පොළොන්නරුව', 'பொலன்னறுவை', 7.95, 81.05),
  ('badulla', 'Badulla', 'බදුල්ල', 'பதுளை', 7.05, 81.05), ('monaragala', 'Monaragala', 'මොණරාගල', 'மொணராகலை', 6.75, 81.35), ('ratnapura', 'Ratnapura', 'රත්නපුරය', 'இரத்தினபுரி', 6.60, 80.60), ('kegalle', 'Kegalle', 'කෑගල්ල', 'கேகாலை', 7.13, 80.35);

insert into app.councils (id, district, kind, ref_prefix, name, name_si, name_ta, lat, lng, radius_km) values
  ('cmb', 'colombo', 'municipal', 'CMB', 'Colombo', 'කොළඹ', 'கொழும்பு', 6.915, 79.865, 12), ('dml', 'colombo', 'municipal', 'DML', 'Dehiwala-Mount Lavinia', 'දෙහිවල-ගල්කිස්ස', 'தெகிவளை-கல்கிசை', 6.845, 79.870, 10),
  ('kot', 'colombo', 'municipal', 'KOT', 'Sri Jayawardenepura Kotte', 'ශ්‍රී ජයවර්ධනපුර කෝට්ටේ', 'ஸ்ரீ ஜயவர்தனபுர கோட்டை', 6.890, 79.905, 10), ('kdw', 'colombo', 'municipal', 'KDW', 'Kaduwela', 'කඩුවෙල', 'கடுவெல', 6.910, 79.965, 13),
  ('mor', 'colombo', 'municipal', 'MOR', 'Moratuwa', 'මොරටුව', 'மொறட்டுவை', 6.790, 79.885, 10), ('neg', 'gampaha', 'municipal', 'NEG', 'Negombo', 'මීගමුව', 'நீர்கொழும்பு', 7.210, 79.845, 12),
  ('gam', 'gampaha', 'municipal', 'GAM', 'Gampaha', 'ගම්පහ', 'கம்பஹா', 7.090, 79.995, 12), ('kal', 'kalutara', 'municipal', 'KAL', 'Kalutara', 'කළුතර', 'களுத்துறை', 6.585, 79.965, 12),
  ('kur', 'kurunegala', 'municipal', 'KUR', 'Kurunegala', 'කුරුණෑගල', 'குருநாகல்', 7.485, 80.365, 12), ('put', 'puttalam', 'municipal', 'PUT', 'Puttalam', 'පුත්තලම', 'புத்தளம்', 8.035, 79.835, 12),
  ('kan', 'kandy', 'municipal', 'KAN', 'Kandy', 'මහනුවර', 'கண்டி', 7.292, 80.635, 12), ('mtl', 'matale', 'municipal', 'MTL', 'Matale', 'මාතලේ', 'மாத்தளை', 7.470, 80.623, 12),
  ('dam', 'matale', 'municipal', 'DAM', 'Dambulla', 'දඹුල්ල', 'தம்புள்ளை', 7.860, 80.650, 15), ('nel', 'nuwara_eliya', 'municipal', 'NEL', 'Nuwara Eliya', 'නුවරඑළිය', 'நுவரெலியா', 6.955, 80.780, 12),
  ('bad', 'badulla', 'municipal', 'BAD', 'Badulla', 'බදුල්ල', 'பதுளை', 6.985, 81.055, 12), ('ban', 'badulla', 'municipal', 'BAN', 'Bandarawela', 'බණ්ඩාරවෙල', 'பண்டாரவளை', 6.830, 80.990, 12),
  ('gal', 'galle', 'municipal', 'GAL', 'Galle', 'ගාල්ල', 'காலி', 6.045, 80.215, 12), ('mat', 'matara', 'municipal', 'MAT', 'Matara', 'මාතර', 'மாத்தறை', 5.950, 80.540, 12),
  ('ham', 'hambantota', 'municipal', 'HAM', 'Hambantota', 'හම්බන්තොට', 'அம்பாந்தோட்டை', 6.130, 81.115, 18), ('rat', 'ratnapura', 'municipal', 'RAT', 'Ratnapura', 'රත්නපුරය', 'இரத்தினபுரி', 6.685, 80.400, 12),
  ('keg', 'kegalle', 'municipal', 'KEG', 'Kegalle', 'කෑගල්ල', 'கேகாலை', 7.250, 80.345, 12), ('anu', 'anuradhapura', 'municipal', 'ANU', 'Anuradhapura', 'අනුරාධපුරය', 'அனுராதபுரம்', 8.330, 80.405, 15),
  ('pol', 'polonnaruwa', 'municipal', 'POL', 'Polonnaruwa', 'පොළොන්නරුව', 'பொலன்னறுவை', 7.940, 81.005, 15), ('jaf', 'jaffna', 'municipal', 'JAF', 'Jaffna', 'යාපනය', 'யாழ்ப்பாணம்', 9.665, 80.015, 12),
  ('vav', 'vavuniya', 'municipal', 'VAV', 'Vavuniya', 'වවුනියාව', 'வவுனியா', 8.755, 80.498, 12), ('bat', 'batticaloa', 'municipal', 'BAT', 'Batticaloa', 'මඩකලපුව', 'மட்டக்களப்பு', 7.725, 81.690, 15),
  ('klm', 'ampara', 'municipal', 'KLM', 'Kalmunai', 'කල්මුණේ', 'கல்முனை', 7.415, 81.825, 12), ('akk', 'ampara', 'municipal', 'AKK', 'Akkaraipattu', 'අක්කරපත්තුව', 'அக்கரைப்பற்று', 7.220, 81.850, 12),
  ('tri', 'trincomalee', 'municipal', 'TRI', 'Trincomalee', 'ත්‍රිකුණාමලය', 'திருகோணமலை', 8.580, 81.225, 15);

-- One desk per district for places outside the municipal councils. Its name comes from the district.
insert into app.councils (id, district, kind, ref_prefix, name, name_si, name_ta, lat, lng, radius_km)
select 'desk_' || d.id, d.id, 'desk', p.prefix, d.name, d.name_si, d.name_ta, d.lat, d.lng, 85
from app.districts d join (values ('colombo', 'CMBD'), ('gampaha', 'GAMD'), ('kalutara', 'KALD'), ('kandy', 'KAND'), ('matale', 'MTLD'), ('nuwara_eliya', 'NELD'), ('galle', 'GALD'), ('matara', 'MATD'),
  ('hambantota', 'HAMD'), ('jaffna', 'JAFD'), ('kilinochchi', 'KILD'), ('mannar', 'MAND'), ('vavuniya', 'VAVD'), ('mullaitivu', 'MULD'), ('batticaloa', 'BATD'), ('ampara', 'AMPD'), ('trincomalee', 'TRID'),
  ('kurunegala', 'KURD'), ('puttalam', 'PUTD'), ('anuradhapura', 'ANUD'), ('polonnaruwa', 'POLD'), ('badulla', 'BADD'), ('monaragala', 'MOND'), ('ratnapura', 'RATD'), ('kegalle', 'KEGD')) p (id, prefix) using (id);

insert into app.departments (id, sort) values ('waste', 1), ('roads', 2), ('lights', 3), ('health', 4), ('parks', 5), ('planning', 6), ('general', 7);
insert into app.categories (code, department, sort, fix_days, priority) values
  ('garbage_missed', 'waste', 1, 3, 'normal'), ('garbage_dumped', 'waste', 2, 3, 'normal'), ('road_damage', 'roads', 3, 10, 'normal'), ('street_light', 'lights', 4, 5, 'normal'),
  ('drain_blocked', 'roads', 5, 6, 'high'), ('road_flooded', 'roads', 6, 2, 'urgent'), ('footpath', 'roads', 7, 10, 'normal'), ('tree_danger', 'parks', 8, 4, 'urgent'),
  ('mosquito', 'health', 9, 4, 'high'), ('public_toilet', 'health', 10, 3, 'normal'), ('animals', 'health', 11, 5, 'normal'), ('park_damage', 'parks', 12, 10, 'low'),
  ('building', 'planning', 13, 14, 'normal'), ('other', 'general', 14, 7, 'normal'),
  ('road_sign', 'roads', 15, 7, 'normal'), ('manhole', 'roads', 16, 2, 'urgent'), ('water_leak', 'roads', 17, 3, 'high'), ('vehicle', 'roads', 18, 10, 'low'), ('bus_stop', 'roads', 19, 10, 'normal'),
  ('bins', 'waste', 20, 3, 'normal'), ('burning', 'health', 21, 2, 'high'), ('sewage', 'health', 22, 2, 'urgent'), ('food', 'health', 23, 3, 'high'), ('market', 'health', 24, 4, 'normal'), ('land', 'health', 25, 10, 'normal'),
  ('noise', 'health', 26, 5, 'normal'), ('posters', 'planning', 27, 7, 'low'), ('cemetery', 'parks', 28, 10, 'normal');
