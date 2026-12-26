// Sinhala and Tamil were drafted by AI. Have native speakers check them before residents use the app.
const en = {
  lead: "See garbage that needs collecting?", sub: "Report it in two minutes. No account needed.", start: "Report a problem", mine: "Your reports", none: "Nothing reported from this phone yet.",
  trial: "Independent trial. Not an official council service. Do not use for emergencies.", staff: "Staff sign in", back: "Back", retry: "Try again", wait: "Please wait…",
  type: "What is the problem?", not_collected: "Garbage not collected", overflowing: "Bin overflowing", dumped: "Garbage dumped here",
  where: "Where is it?", tap: "Tap the map to place the pin.", locate: "Use my location", noLocation: "We could not get your location. Tap the map instead.", place: "Street or landmark",
  photo: "Photo", take: "Add a photo", change: "Change the photo", yourPhoto: "Your photo", warn: "Please avoid faces and number plates.", desc: "Anything else that helps? (optional)",
  send: "Send report", sending: "Sending…", privacy: "We do not ask for your name or number. The collection team will see your photo, the location and what you write.",
  need: "Please choose the problem, place the pin, name the street and add a photo.",
  before: "Before", after: "After", afterWait: "Photo appears here when the work is done", ask: "The team says this is fixed. Is it clean now?", yes: "Yes, it is fixed", no: "No, still a problem", thanks: "Thank you for checking.",
  due: "Fix due by", updates: "What has happened", keep: "Keep this private link to follow your report from any phone.", copy: "Copy link", copied: "Link copied", badLink: "We could not find this report. Please check the link.",
  s_submitted: "Submitted", s_assigned: "Assigned", s_in_progress: "In progress", s_fix_submitted: "Waiting for your answer", s_closed: "Fixed and confirmed", s_reopened: "Reopened", s_rejected: "Not accepted",
  e_submitted: "Report received", e_assigned: "Given to a collection team", e_started: "Work started", e_blocked: "Work is delayed", e_fix_submitted: "Team says it is fixed", e_rejected: "Not accepted",
  n_disposal_closed: "The disposal site is closed.", n_vehicle: "No vehicle is available.", n_access: "The team could not reach the place.", n_unsafe: "No photo: it was not safe to take one.", n_dark: "No photo: it was too dark.", n_no_camera: "No photo: no working camera.",
  n_not_found: "No garbage was found at this place.", n_not_council: "The council is not responsible for this place.", n_unsuitable: "The report or photo was not suitable.",
  bad_input: "Something is missing or too long. Please check the form.", bad_photo: "That photo could not be used. Please try another photo.", outside_area: "This trial only covers the Wellawatte area.", too_many: "Too many reports for now. Please try again later.",
  not_found: "We could not find this.", not_allowed: "You do not have access to this.", changed: "This report has just been updated. Here is the latest.", offline: "No connection. Nothing you entered is lost. Please try again.", signed_out: "Please sign in again.", bad_login: "The email or password is not correct.", unknown: "Something went wrong. Please try again.",
  s_unconfirmed: "Closed, not confirmed", e_confirmed: "The resident confirmed the fix", e_reopened: "A resident said it is not fixed yet", e_overdue: "This is late", e_joined: "Another resident reported this", e_others_confirmed: "Another resident says it is fixed", e_auto_closed: "Closed after 7 days without an answer", e_auto_confirmed: "Closed after 7 days. A resident had confirmed the fix", n_1: "Passed to the supervisor.", n_2: "Passed to the head of department.", near: "Already reported close by. Is it the same problem?", nearYes: "Yes, add me", nearNo: "If not, carry on below.", people: "People reporting this", metres: "m away", answered: "Thank you. Your answer is saved.", late: "This is late. It has been passed to senior staff.",
};
export type Words = Record<keyof typeof en, string>;

const si: Words = {
  lead: "එකතු කළ යුතු කසළ දුටුවාද?", sub: "මිනිත්තු දෙකකින් දන්වන්න. ගිණුමක් අවශ්‍ය නැත.", start: "ගැටලුවක් දන්වන්න", mine: "ඔබේ වාර්තා", none: "මෙම දුරකථනයෙන් තවම කිසිවක් වාර්තා කර නැත.",
  trial: "ස්වාධීන අත්හදා බැලීමකි. නිල සභා සේවාවක් නොවේ. හදිසි අවස්ථා සඳහා භාවිත නොකරන්න.", staff: "කාර්ය මණ්ඩල පිවිසුම", back: "ආපසු", retry: "නැවත උත්සාහ කරන්න", wait: "රැඳී සිටින්න…",
  type: "ගැටලුව කුමක්ද?", not_collected: "කසළ එකතු කර නැත", overflowing: "කසළ බඳුන පිරී ඇත", dumped: "මෙතැන කසළ දමා ඇත",
  where: "එය කොහේද?", tap: "ස්ථානය සලකුණු කිරීමට සිතියම ස්පර්ශ කරන්න.", locate: "මා සිටින ස්ථානය යොදන්න", noLocation: "ඔබ සිටින ස්ථානය ලබා ගත නොහැකි විය. සිතියම ස්පර්ශ කරන්න.", place: "වීදිය හෝ හඳුනාගත හැකි ස්ථානයක්",
  photo: "ඡායාරූපය", take: "ඡායාරූපයක් එක් කරන්න", change: "ඡායාරූපය වෙනස් කරන්න", yourPhoto: "ඔබේ ඡායාරූපය", warn: "මුහුණු සහ වාහන අංක ඇතුළත් නොකරන්න.", desc: "උපකාරී වෙනත් විස්තර (අත්‍යවශ්‍ය නොවේ)",
  send: "වාර්තාව යවන්න", sending: "යවමින්…", privacy: "අපි ඔබේ නම හෝ දුරකථන අංකය නොඉල්ලමු. ඔබේ ඡායාරූපය, ස්ථානය සහ ඔබ ලියන දේ කසළ එකතු කරන කණ්ඩායමට පෙනේ.",
  need: "ගැටලුව තෝරා, ස්ථානය සලකුණු කර, වීදිය ලියා, ඡායාරූපයක් එක් කරන්න.",
  before: "පෙර", after: "පසු", afterWait: "වැඩ අවසන් වූ පසු ඡායාරූපය මෙහි පෙන්වයි", ask: "මෙය විසඳූ බව කණ්ඩායම පවසයි. දැන් පිරිසිදුද?", yes: "ඔව්, විසඳී ඇත", no: "නැත, ගැටලුව තවම ඇත", thanks: "පරීක්ෂා කළාට ස්තුතියි.",
  due: "නියමිත දිනය", updates: "සිදු වූ දේ", keep: "ඕනෑම දුරකථනයකින් ඔබේ වාර්තාව බැලීමට මෙම පුද්ගලික සබැඳිය තබා ගන්න.", copy: "සබැඳිය පිටපත් කරන්න", copied: "පිටපත් කළා", badLink: "මෙම වාර්තාව සොයා ගත නොහැකි විය. සබැඳිය පරීක්ෂා කරන්න.",
  s_submitted: "යොමු කර ඇත", s_assigned: "පවරා ඇත", s_in_progress: "වැඩ කරමින් පවතී", s_fix_submitted: "ඔබේ පිළිතුර බලාපොරොත්තුවෙන්", s_closed: "විසඳා තහවුරු කර ඇත", s_reopened: "නැවත විවෘත කර ඇත", s_rejected: "පිළිගෙන නැත",
  e_submitted: "වාර්තාව ලැබුණි", e_assigned: "කසළ එකතු කරන කණ්ඩායමකට පවරන ලදී", e_started: "වැඩ ආරම්භ විය", e_blocked: "වැඩ ප්‍රමාද වී ඇත", e_fix_submitted: "විසඳූ බව කණ්ඩායම පවසයි", e_rejected: "පිළිගෙන නැත",
  n_disposal_closed: "කසළ බැහැර කරන ස්ථානය වසා ඇත.", n_vehicle: "වාහනයක් නොමැත.", n_access: "කණ්ඩායමට එම ස්ථානයට ළඟා විය නොහැකි විය.", n_unsafe: "ඡායාරූපයක් නැත: ගැනීම ආරක්ෂිත නොවීය.", n_dark: "ඡායාරූපයක් නැත: අඳුරු වැඩිය.", n_no_camera: "ඡායාරූපයක් නැත: කැමරාවක් නොතිබුණි.",
  n_not_found: "මෙම ස්ථානයේ කසළ නොතිබුණි.", n_not_council: "මෙම ස්ථානය සභාවේ වගකීමක් නොවේ.", n_unsuitable: "වාර්තාව හෝ ඡායාරූපය සුදුසු නොවීය.",
  bad_input: "යමක් අඩුයි හෝ දිග වැඩියි. කරුණාකර පරීක්ෂා කරන්න.", bad_photo: "එම ඡායාරූපය භාවිත කළ නොහැක. වෙනත් ඡායාරූපයක් උත්සාහ කරන්න.", outside_area: "මෙම අත්හදා බැලීම වැල්ලවත්ත ප්‍රදේශයට පමණි.", too_many: "දැනට වාර්තා වැඩියි. පසුව නැවත උත්සාහ කරන්න.",
  not_found: "මෙය සොයා ගත නොහැකි විය.", not_allowed: "ඔබට මෙයට ප්‍රවේශය නැත.", changed: "මෙම වාර්තාව දැන් යාවත්කාලීන විය. නවතම තොරතුරු මෙන්න.", offline: "සම්බන්ධතාවය නැත. ඔබ ඇතුළත් කළ දේ නැති වී නැත. නැවත උත්සාහ කරන්න.", signed_out: "නැවත පිවිසෙන්න.", bad_login: "විද්‍යුත් තැපෑල හෝ මුරපදය වැරදියි.", unknown: "යම් දෝෂයක් ඇති විය. නැවත උත්සාහ කරන්න.",
  s_unconfirmed: "තහවුරු කිරීමකින් තොරව වසා ඇත", e_confirmed: "විසඳූ බව පදිංචිකරු තහවුරු කළේය", e_reopened: "තවම විසඳී නැති බව පදිංචිකරුවෙක් පැවසීය", e_overdue: "මෙය ප්‍රමාදයි", e_joined: "තවත් පදිංචිකරුවෙක් මෙය වාර්තා කළේය", e_others_confirmed: "විසඳූ බව තවත් පදිංචිකරුවෙක් පවසයි", e_auto_closed: "දින 7ක් පිළිතුරක් නොමැතිව වසන ලදී", e_auto_confirmed: "දින 7කට පසු වසන ලදී. පදිංචිකරුවෙක් විසඳුම තහවුරු කර තිබුණි", n_1: "අධීක්ෂක වෙත යොමු කරන ලදී.", n_2: "දෙපාර්තමේන්තු ප්‍රධානියා වෙත යොමු කරන ලදී.", near: "අසලින් දැනටමත් වාර්තා කර ඇත. මෙය එම ගැටලුවමද?", nearYes: "ඔව්, මාවත් එක් කරන්න", nearNo: "නැත්නම්, පහළින් ඉදිරියට යන්න.", people: "වාර්තා කළ ගණන", metres: "මීටර් දුරින්", answered: "ස්තුතියි. ඔබේ පිළිතුර සුරැකිණි.", late: "මෙය ප්‍රමාදයි. ජ්‍යෙෂ්ඨ නිලධාරීන් වෙත යොමු කර ඇත.",
};
const ta: Words = {
  lead: "அகற்றப்படாத குப்பையைப் பார்த்தீர்களா?", sub: "இரண்டு நிமிடங்களில் தெரிவியுங்கள். கணக்கு தேவையில்லை.", start: "பிரச்சினையைத் தெரிவிக்க", mine: "உங்கள் முறைப்பாடுகள்", none: "இந்தத் தொலைபேசியிலிருந்து இன்னும் எதுவும் தெரிவிக்கப்படவில்லை.",
  trial: "இது சுயாதீன பரீட்சார்த்த முயற்சி. உத்தியோகபூர்வ மாநகர சபை சேவை அல்ல. அவசர நிலைகளுக்குப் பயன்படுத்த வேண்டாம்.", staff: "பணியாளர் உள்நுழைவு", back: "பின்செல்", retry: "மீண்டும் முயற்சிக்க", wait: "காத்திருக்கவும்…",
  type: "என்ன பிரச்சினை?", not_collected: "குப்பை சேகரிக்கப்படவில்லை", overflowing: "குப்பைத் தொட்டி நிரம்பி வழிகிறது", dumped: "இங்கு குப்பை கொட்டப்பட்டுள்ளது",
  where: "எங்கே உள்ளது?", tap: "இடத்தைக் குறிக்க வரைபடத்தைத் தொடவும்.", locate: "எனது இருப்பிடத்தைப் பயன்படுத்து", noLocation: "உங்கள் இருப்பிடத்தைப் பெற முடியவில்லை. வரைபடத்தைத் தொடவும்.", place: "வீதி அல்லது அடையாள இடம்",
  photo: "புகைப்படம்", take: "புகைப்படம் சேர்க்க", change: "புகைப்படத்தை மாற்ற", yourPhoto: "உங்கள் புகைப்படம்", warn: "முகங்களையும் வாகன இலக்கங்களையும் தவிர்க்கவும்.", desc: "உதவக்கூடிய வேறு விபரங்கள் (விருப்பமெனில்)",
  send: "முறைப்பாட்டை அனுப்பு", sending: "அனுப்பப்படுகிறது…", privacy: "உங்கள் பெயரையோ இலக்கத்தையோ நாங்கள் கேட்பதில்லை. உங்கள் புகைப்படம், இடம், நீங்கள் எழுதுவது ஆகியவற்றைச் சேகரிப்புக் குழு பார்க்கும்.",
  need: "பிரச்சினையைத் தேர்ந்து, இடத்தைக் குறித்து, வீதியை எழுதி, புகைப்படம் சேர்க்கவும்.",
  before: "முன்", after: "பின்", afterWait: "வேலை முடிந்ததும் புகைப்படம் இங்கே தோன்றும்", ask: "இது சரிசெய்யப்பட்டதாகக் குழு கூறுகிறது. இப்போது சுத்தமாக உள்ளதா?", yes: "ஆம், சரிசெய்யப்பட்டது", no: "இல்லை, இன்னும் பிரச்சினை உள்ளது", thanks: "சரிபார்த்ததற்கு நன்றி.",
  due: "முடிக்க வேண்டிய திகதி", updates: "நடந்தவை", keep: "எந்தத் தொலைபேசியிலிருந்தும் பார்க்க இந்தத் தனிப்பட்ட இணைப்பை வைத்திருக்கவும்.", copy: "இணைப்பை நகலெடு", copied: "நகலெடுக்கப்பட்டது", badLink: "இந்த முறைப்பாட்டைக் கண்டுபிடிக்க முடியவில்லை. இணைப்பைச் சரிபார்க்கவும்.",
  s_submitted: "சமர்ப்பிக்கப்பட்டது", s_assigned: "ஒப்படைக்கப்பட்டது", s_in_progress: "வேலை நடைபெறுகிறது", s_fix_submitted: "உங்கள் பதிலுக்காகக் காத்திருக்கிறது", s_closed: "சரிசெய்து உறுதிப்படுத்தப்பட்டது", s_reopened: "மீண்டும் திறக்கப்பட்டது", s_rejected: "ஏற்கப்படவில்லை",
  e_submitted: "முறைப்பாடு பெறப்பட்டது", e_assigned: "சேகரிப்புக் குழுவிடம் ஒப்படைக்கப்பட்டது", e_started: "வேலை தொடங்கியது", e_blocked: "வேலை தாமதமாகியுள்ளது", e_fix_submitted: "சரிசெய்யப்பட்டதாகக் குழு கூறுகிறது", e_rejected: "ஏற்கப்படவில்லை",
  n_disposal_closed: "குப்பை அகற்றும் இடம் மூடப்பட்டுள்ளது.", n_vehicle: "வாகனம் இல்லை.", n_access: "குழுவால் அந்த இடத்தை அடைய முடியவில்லை.", n_unsafe: "புகைப்படம் இல்லை: எடுப்பது பாதுகாப்பாக இருக்கவில்லை.", n_dark: "புகைப்படம் இல்லை: மிகவும் இருட்டாக இருந்தது.", n_no_camera: "புகைப்படம் இல்லை: கேமரா இருக்கவில்லை.",
  n_not_found: "இந்த இடத்தில் குப்பை காணப்படவில்லை.", n_not_council: "இந்த இடம் மாநகர சபையின் பொறுப்பு அல்ல.", n_unsuitable: "முறைப்பாடு அல்லது புகைப்படம் பொருத்தமானதாக இல்லை.",
  bad_input: "ஏதோ விடுபட்டுள்ளது அல்லது மிக நீளமாக உள்ளது. சரிபார்க்கவும்.", bad_photo: "அந்தப் புகைப்படத்தைப் பயன்படுத்த முடியவில்லை. வேறொன்றை முயற்சிக்கவும்.", outside_area: "இந்த முயற்சி வெள்ளவத்தைப் பகுதிக்கு மட்டுமே.", too_many: "இப்போது அதிக முறைப்பாடுகள் உள்ளன. பின்னர் முயற்சிக்கவும்.",
  not_found: "இதைக் கண்டுபிடிக்க முடியவில்லை.", not_allowed: "இதற்கு உங்களுக்கு அனுமதி இல்லை.", changed: "இந்த முறைப்பாடு இப்போது புதுப்பிக்கப்பட்டது. சமீபத்திய நிலை இதோ.", offline: "இணைப்பு இல்லை. நீங்கள் உள்ளிட்டவை அழியவில்லை. மீண்டும் முயற்சிக்கவும்.", signed_out: "மீண்டும் உள்நுழையவும்.", bad_login: "மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது.", unknown: "ஏதோ தவறு நடந்தது. மீண்டும் முயற்சிக்கவும்.",
  s_unconfirmed: "உறுதிப்படுத்தாமல் மூடப்பட்டது", e_confirmed: "சரிசெய்யப்பட்டதை முறைப்பாட்டாளர் உறுதிப்படுத்தினார்", e_reopened: "இன்னும் சரிசெய்யப்படவில்லை என ஒருவர் கூறினார்", e_overdue: "இது தாமதமாகியுள்ளது", e_joined: "மேலும் ஒருவர் இதைத் தெரிவித்தார்", e_others_confirmed: "சரிசெய்யப்பட்டதாக மேலும் ஒருவர் கூறுகிறார்", e_auto_closed: "7 நாட்கள் பதில் இல்லாததால் மூடப்பட்டது", e_auto_confirmed: "7 நாட்களுக்குப் பின் மூடப்பட்டது. ஒருவர் உறுதிப்படுத்தியிருந்தார்", n_1: "மேற்பார்வையாளருக்கு அனுப்பப்பட்டது.", n_2: "திணைக்களத் தலைவருக்கு அனுப்பப்பட்டது.", near: "அருகில் ஏற்கனவே தெரிவிக்கப்பட்டுள்ளது. இது அதே பிரச்சினையா?", nearYes: "ஆம், என்னையும் சேர்க்கவும்", nearNo: "இல்லையெனில், கீழே தொடரவும்.", people: "தெரிவித்தவர்கள்", metres: "மீ தொலைவில்", answered: "நன்றி. உங்கள் பதில் சேமிக்கப்பட்டது.", late: "இது தாமதமாகியுள்ளது. மூத்த அலுவலர்களுக்கு அனுப்பப்பட்டுள்ளது.",
};
export type Language = "en" | "si" | "ta";
export const words: Record<Language, Words> = { en, si, ta };
export const LANGUAGES: [Language, string][] = [["en", "English"], ["si", "සිංහල"], ["ta", "தமிழ்"]];
export function firstLanguage(): Language {
  let saved: string | null = null;
  try { saved = localStorage.getItem("civicconnect.lang"); } catch { /* private mode */ }
  const want = [saved, ...navigator.languages].map((l) => l?.slice(0, 2));
  return (want.find((l) => l === "en" || l === "si" || l === "ta") as Language | undefined) ?? "en";
}
