/**
 * Sinhala for the marks CSV import screen. Merged into SI by catalogue.ts (earlier entries win
 * over these only where the same text already exists elsewhere). Needs a native-speaker proofread.
 */
export const SI_IMPORT: Record<string, string> = {
  "Notification history": "දැනුම්දීම් ඉතිහාසය",
  "Import marks": "ලකුණු ආයාත කරන්න",
  "Import marks from CSV": "CSV වෙතින් ලකුණු ආයාත කරන්න",
  "Upload or paste a CSV mark sheet, preview it, then save it as a draft.":
    "CSV ලකුණු පත්‍රිකාවක් උඩුගත කරන්න හෝ අලවන්න, පෙරදසුන බලා, කෙටුම්පතක් ලෙස සුරකින්න.",
  Class: "පන්තිය",
  "Choose…": "තෝරන්න…",
  Title: "මාතෘකාව",
  "Exam date": "විභාග දිනය",
  Type: "වර්ගය",
  "Topic or paper": "මාතෘකාව හෝ ප්‍රශ්න පත්‍රය",
  "Maximum marks": "උපරිම ලකුණු",
  "Pass mark (optional)": "සමත් ලකුණ (විකල්ප)",
  "Mark sheet (CSV)": "ලකුණු පත්‍රිකාව (CSV)",
  "Header row: admission_no, marks and optionally status (graded, absent, not_submitted). Students are matched by admission number only.":
    "ශීර්ෂ පේළිය: admission_no, marks සහ විකල්පව status (graded, absent, not_submitted). සිසුන් ගැළපෙන්නේ ඇතුළත් වීමේ අංකයෙන් පමණි.",
  "Choose a CSV file": "CSV ගොනුවක් තෝරන්න",
  Preview: "පෙරදසුන",
  "Save as draft": "කෙටුම්පතක් ලෙස සුරකින්න",
  "Ready to save": "සුරැකීමට සූදානම්",
  "Fix the problems below, then preview again": "පහත ගැටලු නිවැරදි කර, නැවත පෙරදසුන බලන්න",
  "{n} rows read": "පේළි {n} ක් කියවන ලදී",
  Line: "පේළිය",
  "Admission no.": "ඇතුළත් වීමේ අංකය",
  Student: "සිසුවා",
  Status: "තත්ත්වය",
  Marks: "ලකුණු",
  Problems: "ගැටලු",
  "Enrolled students not in the file": "ගොනුවේ නොමැති ඇතුළත් වූ සිසුන්",
  "Saved {n} results as a draft. They are not visible to students yet.":
    "ප්‍රතිඵල {n} ක් කෙටුම්පතක් ලෙස සුරකින ලදී. ඒවා සිසුන්ට තවම නොපෙනේ.",
  "Importing only saves drafts. Publish from the Results screen when you have checked them; nothing is sent to anyone from here.":
    "ආයාත කිරීමෙන් කෙටුම්පත් පමණක් සුරැකේ. ඒවා පරීක්ෂා කළ පසු ප්‍රතිඵල තිරයෙන් ප්‍රකාශ කරන්න; මෙතැනින් කිසිවෙකුට කිසිවක් නොයවයි.",
  Marked: "ලකුණු කළ",
  Absent: "නොපැමිණි",
  "Not submitted": "ඉදිරිපත් කර නැත",
  "The marks could not be saved. Nothing was changed.": "ලකුණු සුරැකිය නොහැකි විය. කිසිවක් වෙනස් කර නැත.",
  "Missing admission number.": "ඇතුළත් වීමේ අංකය නැත.",
  "An absent or not-submitted row must not have marks.":
    "නොපැමිණි හෝ ඉදිරිපත් නොකළ පේළියක ලකුණු තිබිය නොහැක.",
  "Marks are missing. Write the mark, or absent / not_submitted.":
    "ලකුණු නැත. ලකුණ, නැතහොත් absent / not_submitted ලියන්න.",
  "The header row needs an admission_no column and a marks column.":
    "ශීර්ෂ පේළියට admission_no තීරුවක් සහ marks තීරුවක් අවශ්‍යයි.",
  "The file is empty.": "ගොනුව හිස්ය.",
  "The file is too large (limit 200 KB).": "ගොනුව ඉතා විශාලයි (සීමාව KB 200).",
  "Import students": "සිසුන් ආයාත කරන්න",
  "Upload or paste a CSV list of students, preview it, then create them without logins.":
    "සිසුන්ගේ CSV ලැයිස්තුවක් උඩුගත කරන්න හෝ අලවන්න, පෙරදසුන බලා, පිවිසුම් නොමැතිව ඔවුන් සාදන්න.",
  "Academic year": "අධ්‍යයන වර්ෂය",
  "Student list (CSV)": "සිසු ලැයිස්තුව (CSV)",
  "Header row: full_name, grade, guardian_name, guardian_phone. Optional: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email.":
    "ශීර්ෂ පේළිය: full_name, grade, guardian_name, guardian_phone. විකල්ප: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email.",
  "Create students": "සිසුන් සාදන්න",
  Grade: "ශ්‍රේණිය",
  Guardian: "භාරකරු",
  "Created {n} students. They have no login yet and nothing was sent to anyone.":
    "සිසුන් {n} දෙනෙක් සාදන ලදී. ඔවුන්ට තවම පිවිසුමක් නැත, කිසිවෙකුට පණිවිඩයක් යවා නැත.",
  "Created {n} students, then stopped at line {line}. Fix that row and import again: students already created are reported as duplicates.":
    "සිසුන් {n} දෙනෙක් සාදා, {line} වන පේළියේදී නතර විය. එම පේළිය නිවැරදි කර නැවත ආයාත කරන්න: දැනටමත් සාදා ඇති සිසුන් අනුපිටපත් ලෙස පෙන්වයි.",
  "Importing creates student records without a login. It never sends a message; use the student profile to create an activation link.":
    "ආයාත කිරීමෙන් පිවිසුමක් නොමැති සිසු වාර්තා සෑදේ. එය කිසි විටෙකත් පණිවිඩයක් නොයවයි; සක්‍රිය කිරීමේ සබැඳියක් සෑදීමට සිසු පැතිකඩ භාවිතා කරන්න.",
  "The students could not be saved. Nothing was changed.": "සිසුන් සුරැකිය නොහැකි විය. කිසිවක් වෙනස් කර නැත.",
  "The header row needs full_name, grade, guardian_name and guardian_phone columns.":
    "ශීර්ෂ පේළියට full_name, grade, guardian_name සහ guardian_phone තීරු අවශ්‍යයි.",
  "The file has no student rows.": "ගොනුවේ සිසු පේළි නැත.",
  "Import students from CSV": "CSV වෙතින් සිසුන් ආයාත කරන්න",
  Notifications: "දැනුම්දීම්",
  "A read-only record of messages to guardians and students: what was queued, sent or skipped. Phone numbers and emails are partly hidden, and message text, links, codes and marks are never stored here.":
    "භාරකරුවන්ට සහ සිසුන්ට යැවූ පණිවිඩවල කියවීමට පමණක් වාර්තාවකි: පෝලිමේ, යැවූ හෝ මඟ හැරියේ කුමක්ද යන්න. දුරකථන අංක සහ ඊමේල් අර්ධ වශයෙන් සඟවා ඇති අතර, පණිවිඩ පෙළ, සබැඳි, කේත සහ ලකුණු මෙහි කිසි විටෙකත් ගබඩා නොවේ.",
  "The notification history could not be loaded. Try again shortly.":
    "දැනුම්දීම් ඉතිහාසය පූරණය කළ නොහැකි විය. මද වේලාවකින් නැවත උත්සාහ කරන්න.",
  "No messages have been recorded yet.": "තවම පණිවිඩ කිසිවක් සටහන් වී නැත.",
  Latest: "නවතම",
  When: "කවදාද",
  Message: "පණිවිඩය",
  Channel: "නාලිකාව",
  To: "වෙත",
  Note: "සටහන",
  "Login activation link": "පිවිසුම සක්‍රිය කිරීමේ සබැඳිය",
  "Activation code": "සක්‍රිය කිරීමේ කේතය",
  "Guardian report link": "භාරකරු වාර්තා සබැඳිය",
  "Guardian report code": "භාරකරු වාර්තා කේතය",
  "Marks published": "ලකුණු ප්‍රකාශයට පත් කළා",
  "Marks corrected": "ලකුණු නිවැරදි කළා",
  "Test message": "පරීක්ෂණ පණිවිඩය",
  SMS: "SMS",
  WhatsApp: "WhatsApp",
  Email: "ඊමේල්",
  "No message provider is set up yet": "පණිවිඩ සපයන්නෙකු තවම සකසා නැත",
  "The guardian has not agreed to this channel": "භාරකරු මෙම නාලිකාවට එකඟ වී නැත",
  queued: "පෝලිමේ",
  sent: "යැවිණි",
  delivered: "ලැබිණි",
  failed: "අසාර්ථකයි",
  skipped: "මඟ හැරිණි",
  "Delivery status": "යැවීමේ තත්ත්වය",
  "No message provider is set up yet. Messages are recorded as skipped and nothing is sent.":
    "පණිවිඩ සපයන්නෙකු තවම සකසා නැත. පණිවිඩ මඟ හැරි ලෙස සටහන් වන අතර කිසිවක් නොයැවේ.",
  "Test mode: messages go to a test provider only. Do not use with real phone numbers.":
    "පරීක්ෂණ ප්‍රකාරය: පණිවිඩ යන්නේ පරීක්ෂණ සපයන්නෙකුට පමණි. සැබෑ දුරකථන අංක සමඟ භාවිත නොකරන්න.",
  "Guardians who agreed to receive messages": "පණිවිඩ ලැබීමට එකඟ වූ භාරකරුවන්",
  "Student list (CSV or Excel)": "සිසු ලැයිස්තුව (CSV හෝ Excel)",
  "Mark sheet (CSV or Excel)": "ලකුණු පත්‍රිකාව (CSV හෝ Excel)",
  "Header row: full_name, grade, guardian_name, guardian_phone. Optional: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email. Accepts .csv and .xlsx (no macros, up to 1000 rows).":
    "ශීර්ෂ පේළිය: full_name, grade, guardian_name, guardian_phone. විකල්ප: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email. .csv සහ .xlsx පිළිගනී (මැක්‍රෝ නැත, පේළි 1000 දක්වා).",
  "Header row: admission_no, marks and optionally status (graded, absent, not_submitted). Students are matched by admission number only. Accepts .csv and .xlsx (no macros, up to 1000 rows).":
    "ශීර්ෂ පේළිය: admission_no, marks සහ විකල්පව status (graded, absent, not_submitted). සිසුන් ගැළපෙන්නේ ඇතුළත් වීමේ අංකයෙන් පමණි. .csv සහ .xlsx පිළිගනී (මැක්‍රෝ නැත, පේළි 1000 දක්වා).",
  "Choose a CSV or Excel file": "CSV හෝ Excel ගොනුවක් තෝරන්න",
  "Or paste CSV text": "නැතහොත් CSV පෙළ අලවන්න",
  "Column mapping": "තීරු ගැළපීම",
  "If your columns have different names, choose which column holds each field, then preview again. Leave on automatic when the names already match.":
    "ඔබගේ තීරුවල නම් වෙනස් නම්, එක් එක් ක්ෂේත්‍රය ඇති තීරුව තෝරා, නැවත පෙරදසුන බලන්න. නම් දැනටමත් ගැළපේ නම් ස්වයංක්‍රීය ලෙස තබන්න.",
  Automatic: "ස්වයංක්‍රීය",
  "Download Excel template": "Excel අච්චුව බාගන්න",
  "Download CSV template": "CSV අච්චුව බාගන්න",
  "Full name": "සම්පූර්ණ නම",
  "Guardian name": "භාරකරුගේ නම",
  "Guardian phone": "භාරකරුගේ දුරකථනය",
  "Admission number": "ඇතුළත් වීමේ අංකය",
  School: "පාසල",
  "Student phone": "සිසුවාගේ දුරකථනය",
  Relationship: "සම්බන්ධය",
  "Guardian WhatsApp": "භාරකරුගේ WhatsApp",
  "Guardian email": "භාරකරුගේ ඊමේල්",
  "Importing creates student records without a login. It never sends a message; use the student profile to create an activation link. Either every row is created or none is.":
    "ආයාත කිරීමෙන් පිවිසුමක් නොමැති සිසු වාර්තා සෑදේ. එය කිසි විටෙකත් පණිවිඩයක් නොයවයි; සක්‍රිය කිරීමේ සබැඳියක් සෑදීමට සිසු පැතිකඩ භාවිතා කරන්න. සියලු පේළි සෑදේ, නැතහොත් එකක්වත් නොසෑදේ.",
  "The import stopped at data row {n}. Nothing was created.":
    "ආයාත කිරීම දත්ත පේළිය {n} හිදී නතර විය. කිසිවක් සාදා නැත.",
  "Upload or paste a CSV or Excel list of students, preview it, then create them without logins.":
    "සිසුන්ගේ CSV හෝ Excel ලැයිස්තුවක් උඩුගත කරන්න හෝ අලවන්න, පෙරදසුන බලා, පිවිසුම් නොමැතිව ඔවුන් සාදන්න.",
  "Upload or paste a CSV or Excel mark sheet, preview it, then save it as a draft.":
    "CSV හෝ Excel ලකුණු පත්‍රිකාවක් උඩුගත කරන්න හෝ අලවන්න, පෙරදසුන බලා, කෙටුම්පතක් ලෙස සුරකින්න.",
  "Import history": "ආයාත කිරීමේ ඉතිහාසය",
  File: "ගොනුව",
  "Rows applied": "යෙදූ පේළි",
  By: "කළේ",
  "Pasted text": "අලවන ලද පෙළ",
  "The import history could not be loaded.": "ආයාත ඉතිහාසය පූරණය කළ නොහැකි විය.",
  "No imports yet.": "තවම ආයාත කිරීම් නැත.",
  "Only .csv and .xlsx files can be imported (not .xls, .xlsm, .ods or others).":
    "ආයාත කළ හැක්කේ .csv සහ .xlsx ගොනු පමණි (.xls, .xlsm, .ods හෝ වෙනත් ඒවා නොවේ).",
  "That file is not a text CSV. Save it as CSV or XLSX and try again.":
    "එම ගොනුව පෙළ CSV එකක් නොවේ. CSV හෝ XLSX ලෙස සුරකින්න, නැවත උත්සාහ කරන්න.",
  "The file is too large (limit 2 MB).": "ගොනුව ඉතා විශාලයි (සීමාව MB 2).",
  "That is not a valid .xlsx file.": "එය වලංගු .xlsx ගොනුවක් නොවේ.",
  "That .xlsx file is not a normal workbook (too many parts).":
    "එම .xlsx ගොනුව සාමාන්‍ය වැඩපොතක් නොවේ (කොටස් වැඩියි).",
  "That .xlsx file expands to far more data than a mark sheet needs.":
    "එම .xlsx ගොනුව ලකුණු පත්‍රිකාවකට අවශ්‍ය ප්‍රමාණයට වඩා බොහෝ දත්ත දක්වා විහිදේ.",
  "Workbooks with macros are not accepted. Save a plain .xlsx without macros.":
    "මැක්‍රෝ සහිත වැඩපොත් පිළිගනු නොලැබේ. මැක්‍රෝ නොමැති සාමාන්‍ය .xlsx ලෙස සුරකින්න.",
  "Workbooks with links to other files are not accepted.":
    "වෙනත් ගොනුවලට සබැඳි සහිත වැඩපොත් පිළිගනු නොලැබේ.",
  "That .xlsx file contains unsafe content and was not read.":
    "එම .xlsx ගොනුවේ අනාරක්ෂිත අන්තර්ගතයක් ඇති බැවින් එය කියවා නැත.",
  "No worksheet was found in that .xlsx file.": "එම .xlsx ගොනුවේ වැඩපත්‍රයක් හමු නොවීය.",
  "Too many rows (limit 1000).": "පේළි වැඩියි (සීමාව 1000).",
  "Too many columns (limit 40).": "තීරු වැඩියි (සීමාව 40).",
  "That file could not be read. It may be damaged.": "එම ගොනුව කියවිය නොහැකි විය. එය හානි වී තිබිය හැක.",
  "Notification settings": "දැනුම්දීම් සැකසුම්",
  "Choose which messages go to guardians, in which language and when. Provider passwords and keys are set on the server and are never shown here.":
    "භාරකරුවන්ට යන පණිවිඩ, භාෂාව සහ වේලාව තෝරන්න. සපයන්නන්ගේ මුරපද සහ යතුරු සේවාදායකයේ සකසන අතර ඒවා කිසි විටෙකත් මෙහි නොපෙන්වයි.",
  "Provider status": "සපයන්නාගේ තත්ත්වය",
  "NOT CONFIGURED": "සකසා නැත",
  "TEST (nothing is really sent)": "පරීක්ෂණ (සැබැවින්ම කිසිවක් නොයැවේ)",
  LIVE: "සජීවී",
  "Credentials found, live delivery not switched on": "අක්තපත්‍ර හමුවිය, සජීවී යැවීම ක්‍රියාත්මක කර නැත",
  "Notify.lk": "Notify.lk",
  "WhatsApp Business Cloud API": "WhatsApp Business Cloud API",
  "Test provider": "පරීක්ෂණ සපයන්නා",
  "No provider": "සපයන්නෙකු නැත",
  "Live delivery needs provider accounts and approved WhatsApp templates. Until then nothing is sent and messages are recorded as skipped.":
    "සජීවී යැවීමට සපයන්නන්ගේ ගිණුම් සහ අනුමත WhatsApp අච්චු අවශ්‍යයි. ඒ වන තෙක් කිසිවක් නොයැවෙන අතර පණිවිඩ මඟ හැරි ලෙස සටහන් වේ.",
  "What is sent": "යවන දේ",
  Channels: "නාලිකා",
  "Tell guardians when results are published for": "ප්‍රතිඵල ප්‍රකාශ කළ විට භාරකරුවන්ට දන්වන්නේ",
  "Daily papers": "දෛනික ප්‍රශ්න පත්‍ර",
  "Weekly papers": "සතිපතා ප්‍රශ්න පත්‍ර",
  "Monthly papers": "මාසික ප්‍රශ්න පත්‍ර",
  "Term papers": "වාර ප්‍රශ්න පත්‍ර",
  "Marks corrections": "ලකුණු නිවැරදි කිරීම්",
  "Sent only for students whose mark or status really changed.":
    "ලකුණ හෝ තත්ත්වය සැබැවින්ම වෙනස් වූ සිසුන් සඳහා පමණක් යවයි.",
  "Message language": "පණිවිඩ භාෂාව",
  "Quiet hours (Sri Lanka time)": "නිශ්ශබ්ද වේලාවන් (ශ්‍රී ලංකා වේලාව)",
  "Do not send during quiet hours": "නිශ්ශබ්ද වේලාවන්හි නොයවන්න",
  "Marks messages wait until quiet hours end. Messages staff send by hand are not held back.":
    "ලකුණු පණිවිඩ නිශ්ශබ්ද වේලාව අවසන් වන තෙක් රැඳේ. කාර්ය මණ්ඩලය අතින් යවන පණිවිඩ නොරැඳේ.",
  From: "සිට",
  Until: "දක්වා",
  "Save settings": "සැකසුම් සුරකින්න",
  "Notification settings saved.": "දැනුම්දීම් සැකසුම් සුරැකිණි.",
  "Choose Sinhala or English.": "සිංහල හෝ ඉංග්‍රීසි තෝරන්න.",
  "Use a time such as 21:00.": "21:00 වැනි වේලාවක් භාවිත කරන්න.",
  "Use a time such as 07:00.": "07:00 වැනි වේලාවක් භාවිත කරන්න.",
  "The start and end must be different.": "ආරම්භය සහ අවසානය වෙනස් විය යුතුයි.",
  "Failed and unconfirmed messages": "අසාර්ථක සහ තහවුරු නොකළ පණිවිඩ",
  "Run the worker now": "සේවකය දැන් ක්‍රියාත්මක කරන්න",
  "No failed or unconfirmed messages.": "අසාර්ථක හෝ තහවුරු නොකළ පණිවිඩ නැත.",
  Resend: "නැවත යවන්න",
  "Queued again.": "නැවත පෝලිමට දමන ලදී.",
  "That message no longer exists.": "එම පණිවිඩය තවදුරටත් නැත.",
  "This message cannot be resent (already delivered, or the guardian has not agreed to this channel).":
    "මෙම පණිවිඩය නැවත යැවිය නොහැක (දැනටමත් ලැබී ඇත, නැතහොත් භාරකරු මෙම නාලිකාවට එකඟ වී නැත).",
  "Unconfirmed means the provider may or may not have delivered it. It is never retried automatically, so a guardian is not messaged twice; resend only if you are sure it did not arrive.":
    "තහවුරු නොකළ යනු සපයන්නා එය බෙදා හැර ඇති හෝ නැති බවයි. එය ස්වයංක්‍රීයව නැවත උත්සාහ නොකරයි, එබැවින් භාරකරුට දෙවරක් පණිවිඩ නොයයි; එය නොලැබුණු බව ඔබට විශ්වාස නම් පමණක් නැවත යවන්න.",
  expired: "කල් ඉකුත් වී",
  unconfirmed: "තහවුරු නැත",
  sending: "යවමින්",
  "සිංහල (Sinhala)": "සිංහල (Sinhala)",
  English: "ඉංග්‍රීසි (English)",
};
