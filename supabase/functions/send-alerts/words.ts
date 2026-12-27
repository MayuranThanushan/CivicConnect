// What an alert says. Short, because a text in Sinhala or Tamil holds only 70 letters, and with no name, street or message in it:
// anyone may see the screen of a phone. {0} is the reference number.
export type Said = "assigned" | "fix_submitted" | "rejected" | "transferred" | "message" | "grouped" | "note_reply" | "area_new" | "area_fixed" | "collection";
export type Tongue = "en" | "si" | "ta";
export const SAID: Record<Tongue, Record<Said, string>> = {
  en: { assigned: "{0}: a team has your report.", fix_submitted: "{0}: the team says it is fixed. Is it?", rejected: "{0} was not accepted. See why.", transferred: "{0} moved to another council.", message: "{0}: the council replied.", grouped: "{0}: others reported this too. One team has it.", note_reply: "The council answered your message.", area_new: "A new problem on a street you follow.", area_fixed: "Fixed on a street you follow.", collection: "Garbage is collected tomorrow. Put it out." },
  si: { assigned: "{0}: ඔබේ වාර්තාව කණ්ඩායමකට භාර දුන්නා.", fix_submitted: "{0}: විසඳූ බව කණ්ඩායම කියයි. ඇත්තද?", rejected: "{0} පිළිගත්තේ නැත. හේතුව බලන්න.", transferred: "{0} වෙනත් සභාවකට යොමු කළා.", message: "{0}: සභාව පිළිතුරු දුන්නා.", grouped: "{0}: තවත් අය මෙය වාර්තා කළා. එක් කණ්ඩායමක් භාරයි.", note_reply: "සභාව ඔබේ පණිවිඩයට පිළිතුරු දුන්නා.", area_new: "ඔබ බලා සිටින වීදියේ අලුත් ගැටලුවක්.", area_fixed: "ඔබ බලා සිටින වීදියේ ගැටලුවක් විසඳුණා.", collection: "හෙට කසළ එකතු කරයි. පිටත තබන්න." },
  ta: { assigned: "{0}: உங்கள் முறைப்பாடு ஒரு குழுவிடம் உள்ளது.", fix_submitted: "{0}: சரிசெய்ததாகக் குழு கூறுகிறது. சரியா?", rejected: "{0} ஏற்கப்படவில்லை. காரணம் பாருங்கள்.", transferred: "{0} வேறு சபைக்கு மாற்றப்பட்டது.", message: "{0}: சபை பதிலளித்தது.", grouped: "{0}: வேறு சிலரும் முறைப்பாடு செய்தனர். ஒரே குழு கவனிக்கிறது.", note_reply: "உங்கள் செய்திக்குச் சபை பதிலளித்தது.", area_new: "நீங்கள் பின்தொடரும் வீதியில் புதிய பிரச்சினை.", area_fixed: "நீங்கள் பின்தொடரும் வீதியில் ஒன்று சரியானது.", collection: "நாளை குப்பை சேகரிக்கப்படும். வெளியே வையுங்கள்." },
};
export const STOP: Record<Tongue, string> = {
  en: "You asked for these emails. Turn them off under My details:",
  si: "මෙම ඊමේල් ඉල්ලුවේ ඔබයි. නවත්වන්න, මගේ විස්තර යටතේ:",
  ta: "இந்த மின்னஞ்சல்களை நீங்கள் கேட்டீர்கள். நிறுத்த, எனது விவரங்களுக்குச் செல்லுங்கள்:",
};
export const say = (kind: Said, ref: string, lang: Tongue) => SAID[lang][kind].replace("{0}", ref);
