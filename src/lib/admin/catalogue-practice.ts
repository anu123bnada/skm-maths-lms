/**
 * Sinhala for the admin screens of enrolments, fee plans, lessons, the practice bank, website
 * content and settings. Merged into SI by catalogue.ts. Added by Agent 01 on 22 Nov 2026 for the
 * release. Needs a native-speaker proofread before it is called final (docs/qa/sinhala-review.md).
 * An unknown string still falls back to English, never to a blank.
 */
export const SI_PRACTICE: Record<string, string> = {
  // Add a student without a login
  "Add student": "සිසුවෙකු එක් කරන්න",
  "Register a student who has no Gmail or phone login. The student gets a permanent record now, can receive marks, and can activate a login later.":
    "Gmail හෝ දුරකථන පිවිසුමක් නැති සිසුවෙකු ලියාපදිංචි කරන්න. සිසුවාට දැන්ම ස්ථිර වාර්තාවක් ලැබෙන අතර, ලකුණු ලබා ගත හැකි අතර, පසුව පිවිසුමක් සක්‍රීය කළ හැක.",
  "Full name": "සම්පූර්ණ නම",
  "Admission number": "ඇතුළත් වීමේ අංකය",
  "Optional, e.g. SKM-2027-001. Must be unique.": "අත්‍යවශ්‍ය නොවේ, උදා. SKM-2027-001. අද්විතීය විය යුතුය.",
  "Student phone": "සිසුවාගේ දුරකථනය",
  "Optional. Not used to sign in.": "අත්‍යවශ්‍ය නොවේ. පිවිසීමට භාවිත නොකරයි.",
  Guardian: "භාරකරු",
  "Guardian name": "භාරකරුගේ නම",
  Relationship: "සම්බන්ධතාව",
  Mother: "මව",
  Father: "පියා",
  Other: "වෙනත්",
  "Guardian mobile (SMS)": "භාරකරුගේ ජංගම අංකය (SMS)",
  "Reports and notifications go here once messaging is configured.":
    "පණිවිඩ යැවීම සකසන විට වාර්තා සහ දැනුම්දීම් මෙයට යවයි.",
  "Guardian WhatsApp": "භාරකරුගේ WhatsApp",
  "Guardian email": "භාරකරුගේ ඊමේල්",
  "Optional.": "අත්‍යවශ්‍ය නොවේ.",
  "This is a different student even if the name, grade and guardian phone match an existing record.":
    "නම, ශ්‍රේණිය සහ භාරකරුගේ දුරකථනය පවතින වාර්තාවකට ගැළපුණත් මෙය වෙනත් සිසුවෙකි.",
  "That admission number is already used.": "එම ඇතුළත් වීමේ අංකය දැනටමත් භාවිතයේ ඇත.",
  "A student with the same name, grade and guardian phone already exists. If this is a different child, tick the confirmation box and save again.":
    "එම නම, ශ්‍රේණිය සහ භාරකරුගේ දුරකථනය ඇති සිසුවෙකු දැනටමත් සිටී. මෙය වෙනත් දරුවෙකු නම්, තහවුරු කිරීමේ කොටුව සලකුණු කර නැවත සුරකින්න.",
  "Tick this only if this is a different student.": "මෙය වෙනත් සිසුවෙකු නම් පමණක් සලකුණු කරන්න.",

  // Student profile
  "Pending — registered, not yet approved": "පොරොත්තුවෙන් — ලියාපදිංචි වී ඇත, තවම අනුමත කර නැත",
  "Suspended — no class access": "අත්හිටවූ — පන්තිවලට ප්‍රවේශයක් නැත",
  "Archived — left the class": "සංරක්ෂිත — පන්තියෙන් ඉවත් වී ඇත",
  "No admission number yet": "ඇතුළත් වීමේ අංකයක් තවම නැත",
  Email: "ඊමේල්",
  Mobile: "ජංගම අංකය",
  School: "පාසල",
  District: "දිස්ත්‍රික්කය",
  Registered: "ලියාපදිංචි වූ දිනය",
  Student: "සිසුවා",
  Staff: "කාර්ය මණ්ඩලය",
  System: "පද්ධතිය",
  primary: "ප්‍රධාන",
  mother: "මව",
  father: "පියා",
  guardian: "භාරකරු",
  other: "වෙනත්",

  "No topics yet. Add one below.": "තවම මාතෘකා නැත. පහතින් එකක් එක් කරන්න.",
  "Topic or paper": "මාතෘකාව හෝ ප්‍රශ්න පත්‍රය",
  Submitted: "ඉදිරිපත් කළ",
  "No papers yet. Add one below, then add its questions.":
    "තවම ප්‍රශ්න පත්‍ර නැත. පහතින් එකක් එක් කර, පසුව එහි ප්‍රශ්න එක් කරන්න.",
  mark: "ලකුණ",
  marks: "ලකුණු",
  Filter: "පෙරහන",
  Active: "සක්‍රිය",
  Paused: "විරාම කළ",
  Cancelled: "අවලංගු කළ",
  All: "සියල්ල",
  "All classes": "සියලු පන්ති",

  // Enrolments and fee plans
  Requests: "ඉල්ලීම්",
  Completed: "සම්පූර්ණ කළ",
  "No requests waiting for review.": "සමාලෝචනය බලාපොරොත්තුවෙන් ඉල්ලීම් නැත.",
  "Enrolment status": "ඇතුළත් වීමේ තත්ත්වය",
  "Fee plans": "ගාස්තු සැලසුම්",
  "The website shows the monthly fee from a class's active plan. Changing a plan does not change invoices that already exist.":
    "වෙබ් අඩවිය පන්තියක සක්‍රීය සැලසුමෙන් මාසික ගාස්තුව පෙන්වයි. සැලසුමක් වෙනස් කිරීමෙන් දැනටමත් ඇති ඉන්වොයිස් වෙනස් නොවේ.",
  Plans: "සැලසුම්",
  "No fee plans. Classes are shown on the website without a fee.":
    "ගාස්තු සැලසුම් නැත. පන්ති වෙබ් අඩවියේ ගාස්තුවකින් තොරව පෙන්වයි.",
  "Add a fee plan": "ගාස්තු සැලසුමක් එක් කරන්න",

  // Lessons
  "Units, lessons, recordings and files for each class. New lessons start as drafts; students see a lesson only after you publish it and only when their access allows.":
    "සෑම පන්තියකටම ඒකක, පාඩම්, පටිගත කිරීම් සහ ගොනු. නව පාඩම් කෙටුම්පත් ලෙස ආරම්භ වේ; ඔබ ප්‍රකාශ කළ පසු සහ ඔවුන්ගේ ප්‍රවේශය ඉඩ දෙන විට පමණක් සිසුන්ට පාඩම පෙනේ.",
  "Choose a class": "පන්තියක් තෝරන්න",
  "No classes yet. Create a class first.": "තවම පන්ති නැත. පළමුව පන්තියක් සාදන්න.",

  // Practice bank: overview
  "O/L practice bank": "සා.පෙළ පුහුණු ප්‍රශ්න බැංකුව",
  "Topics, papers and results for Grades 6 to 11. Students practise only their own grade, and only what you publish. Multiple-choice answers are marked automatically; written answers are marked by a teacher.":
    "6 සිට 11 දක්වා ශ්‍රේණි සඳහා මාතෘකා, ප්‍රශ්න පත්‍ර සහ ප්‍රතිඵල. සිසුන් පුහුණු වන්නේ තමන්ගේම ශ්‍රේණියේ සහ ඔබ ප්‍රකාශ කළ දේ පමණි. බහුවරණ පිළිතුරු ස්වයංක්‍රීයව ලකුණු කෙරේ; ලිඛිත පිළිතුරු ගුරුවරයෙකු ලකුණු කරයි.",
  "Overview, topics and papers": "දළ විශ්ලේෂණය, මාතෘකා සහ ප්‍රශ්න පත්‍ර",
  Questions: "ප්‍රශ්න",
  "Marking and results": "ලකුණු කිරීම සහ ප්‍රතිඵල",
  "All grades": "සියලු ශ්‍රේණි",
  Grade: "ශ්‍රේණිය",
  "Result summary by topic": "මාතෘකා අනුව ප්‍රතිඵල සාරාංශය",
  "Counts come from finished attempts. Accuracy covers answers that have marks: every multiple-choice answer, and written answers a teacher has marked.":
    "ගණන් ගන්නේ අවසන් කළ උත්සාහවලිනි. නිරවද්‍යතාවයට ලකුණු ඇති පිළිතුරු ඇතුළත් වේ: සියලු බහුවරණ පිළිතුරු සහ ගුරුවරයෙකු ලකුණු කළ ලිඛිත පිළිතුරු.",
  "No topics yet.": "තවම මාතෘකා නැත.",
  Topics: "මාතෘකා",
  Papers: "ප්‍රශ්න පත්‍ර",
  "Written answers to mark": "ලකුණු කළ යුතු ලිඛිත පිළිතුරු",
  Photos: "ඡායාරූප",
  "Topics (0)": "මාතෘකා (0)",
  "No topics": "මාතෘකා නැත",
  "yet. Add one below.": "තවම. පහතින් එකක් එක් කරන්න.",
  "Add a topic": "මාතෘකාවක් එක් කරන්න",
  "Topics belong to one grade. Students see a topic only while it is published.":
    "සෑම මාතෘකාවක්ම එක් ශ්‍රේණියකට අයිති වේ. මාතෘකාව ප්‍රකාශිත කාලය තුළ පමණක් සිසුන්ට පෙනේ.",
  "Choose a grade": "ශ්‍රේණියක් තෝරන්න",
  "Topic (English)": "මාතෘකාව (ඉංග්‍රීසි)",
  "Topic (Sinhala)": "මාතෘකාව (සිංහල)",
  "Add topic": "මාතෘකාව එක් කරන්න",
  "Papers (0)": "ප්‍රශ්න පත්‍ර (0)",
  "No papers": "ප්‍රශ්න පත්‍ර නැත",
  "yet. Add one below, then add its questions.": "තවම. පහතින් එකක් එක් කර, පසුව එහි ප්‍රශ්න එක් කරන්න.",
  "Add a paper": "ප්‍රශ්න පත්‍රයක් එක් කරන්න",
  "Kinds: past paper, model paper, teacher set. Add the questions afterwards from the Questions section.":
    "වර්ග: පැරණි ප්‍රශ්න පත්‍රය, ආදර්ශ ප්‍රශ්න පත්‍රය, ගුරුවරයා සකස් කළ කට්ටලය. ප්‍රශ්න පසුව ප්‍රශ්න අංශයෙන් එක් කරන්න.",
  "Past paper": "පැරණි ප්‍රශ්න පත්‍රය",
  "Teacher's set": "ගුරුවරයා සකස් කළ කට්ටලය",
  Year: "වර්ෂය",
  "Required for a past paper.": "පැරණි ප්‍රශ්න පත්‍රයකට අවශ්‍යයි.",
  "Time limit (minutes)": "කාල සීමාව (මිනිත්තු)",
  "Where this paper comes from": "මෙම ප්‍රශ්න පත්‍රය පැමිණෙන්නේ කොහින්ද",
  "A short note shown to students, e.g. the exam name. Enter questions yourself: do not copy a paper you do not have the right to use.":
    "සිසුන්ට පෙන්වන කෙටි සටහනක්, උදා. විභාගයේ නම. ප්‍රශ්න ඔබම ඇතුළත් කරන්න: ඔබට භාවිත කිරීමට අයිතියක් නොමැති ප්‍රශ්න පත්‍රයක් පිටපත් නොකරන්න.",
  "Add paper": "ප්‍රශ්න පත්‍රය එක් කරන්න",
  "Practice Hub sections": "පුහුණු මධ්‍යස්ථාන අංශ",
  "Filter by grade": "ශ්‍රේණිය අනුව පෙරන්න",

  // Practice bank: marking
  "Written answers are never marked automatically. Each one waits here for a teacher, and the student's total stays hidden until every written answer is marked.":
    "ලිඛිත පිළිතුරු කිසිවිටෙක ස්වයංක්‍රීයව ලකුණු නොකෙරේ. සෑම එකක්ම ගුරුවරයෙකු සඳහා මෙහි රැඳී සිටින අතර, සියලු ලිඛිත පිළිතුරු ලකුණු කරන තුරු සිසුවාගේ මුළු ලකුණු සැඟවී පවතී.",
  "Written answers to mark (0)": "ලකුණු කළ යුතු ලිඛිත පිළිතුරු (0)",
  "Nothing is waiting for marking.": "ලකුණු කිරීම බලාපොරොත්තුවෙන් කිසිවක් නැත.",
  "Recent finished attempts": "මෑත කාලයේ අවසන් කළ උත්සාහ",
  "No student has finished a practice quiz yet.": "කිසිදු සිසුවෙක් තවම පුහුණු ප්‍රශ්නාවලියක් අවසන් කර නැත.",

  // Practice bank: questions
  "Practice questions": "පුහුණු ප්‍රශ්න",
  "Everything students can be asked, including drafts. Only published questions reach students.":
    "සිසුන්ගෙන් අසන්නට හැකි සියල්ල, කෙටුම්පත් ඇතුළුව. ප්‍රකාශිත ප්‍රශ්න පමණක් සිසුන් වෙත ළඟා වේ.",
  "New question": "නව ප්‍රශ්නය",
  Topic: "මාතෘකාව",
  "All topics": "සියලු මාතෘකා",
  Paper: "ප්‍රශ්න පත්‍රය",
  "All papers": "සියලු ප්‍රශ්න පත්‍ර",
  Status: "තත්ත්වය",
  "Any status": "ඕනෑම තත්ත්වයක්",
  draft: "කෙටුම්පත",
  published: "ප්‍රකාශිත",
  archived: "සංරක්ෂිත",
  Type: "වර්ගය",
  "Any type": "ඕනෑම වර්ගයක්",
  "Multiple choice": "බහුවරණ",
  Written: "ලිඛිත",
  Difficulty: "දුෂ්කරතාව",
  "Any difficulty": "ඕනෑම දුෂ්කරතාවයක්",
  easy: "පහසු",
  medium: "මධ්‍යම",
  hard: "අමාරු",
  "Apply filters": "පෙරහන් යොදන්න",
  Clear: "මකන්න",
  "Questions (0)": "ප්‍රශ්න (0)",
  "No questions match. Add one with “New question”.":
    "ගැළපෙන ප්‍රශ්න නැත. “නව ප්‍රශ්නය” මගින් එකක් එක් කරන්න.",

  // Practice bank: new question
  "New questions start as drafts. Publish when the options and answer are ready.":
    "නව ප්‍රශ්න කෙටුම්පත් ලෙස ආරම්භ වේ. විකල්ප සහ පිළිතුර සූදානම් වූ පසු ප්‍රකාශ කරන්න.",
  "There are no topics yet. Add a topic on the overview page first.":
    "තවම මාතෘකා නැත. පළමුව දළ විශ්ලේෂණ පිටුවේ මාතෘකාවක් එක් කරන්න.",
  "Choose a topic": "මාතෘකාවක් තෝරන්න",
  "Must belong to the grade above.": "ඉහත ශ්‍රේණියට අයිති විය යුතුය.",
  "Multiple choice (automatic)": "බහුවරණ (ස්වයංක්‍රීය)",
  "Written (teacher marks)": "ලිඛිත (ගුරුවරයා ලකුණු කරයි)",
  "Multiple choice is marked automatically. Written answers are marked by a teacher.":
    "බහුවරණ ස්වයංක්‍රීයව ලකුණු කෙරේ. ලිඛිත පිළිතුරු ගුරුවරයෙකු ලකුණු කරයි.",
  Easy: "පහසු",
  Hard: "අමාරු",
  "Paper (optional)": "ප්‍රශ්න පත්‍රය (විකල්ප)",
  "Not part of a paper": "ප්‍රශ්න පත්‍රයක කොටසක් නොවේ",
  "Number in the paper": "ප්‍රශ්න පත්‍රයේ අංකය",
  "Papers show questions in this order.": "ප්‍රශ්න පත්‍ර ප්‍රශ්න පෙන්වන්නේ මෙම අනුපිළිවෙලටයි.",
  "Plain text. Write at least one language. Mathematics is shown as typed (for example x^2 + 3x - 4 = 0), so use the form you want students to read.":
    "සරල පෙළ. අවම වශයෙන් එක් භාෂාවකින් ලියන්න. ගණිතය ටයිප් කළ ආකාරයටම පෙන්වයි (උදා. x^2 + 3x - 4 = 0), එබැවින් සිසුන් කියවීමට අවශ්‍ය ආකාරය භාවිත කරන්න.",
  "Options (multiple choice only)": "විකල්ප (බහුවරණ පමණක්)",
  "Fill in at least two. A row left empty is not shown to students. Ignored for written questions.":
    "අවම වශයෙන් දෙකක් පුරවන්න. හිස්ව තැබූ පේළියක් සිසුන්ට නොපෙන්වයි. ලිඛිත ප්‍රශ්න සඳහා නොසලකා හැරේ.",
  Option: "විකල්පය",
  "Correct option": "නිවැරදි විකල්පය",
  "Choose the correct option": "නිවැරදි විකල්පය තෝරන්න",
  "Option A": "විකල්පය A",
  "Option B": "විකල්පය B",
  "Option C": "විකල්පය C",
  "Option D": "විකල්පය D",
  "Option E": "විකල්පය E",
  "Students never receive this until they have finished the quiz.":
    "ප්‍රශ්නාවලිය අවසන් කරන තුරු සිසුන්ට මෙය කිසිවිටෙක නොලැබේ.",
  "Explanation (English)": "පැහැදිලි කිරීම (ඉංග්‍රීසි)",
  "Explanation (Sinhala)": "පැහැදිලි කිරීම (සිංහල)",
  "Model answer (English, written questions)": "ආදර්ශ පිළිතුර (ඉංග්‍රීසි, ලිඛිත ප්‍රශ්න)",
  "Shown to the student and to the marker. Not used to mark anything.":
    "සිසුවාට සහ ලකුණු කරන්නාට පෙන්වයි. කිසිවක් ලකුණු කිරීමට භාවිත නොකරයි.",
  "Model answer (Sinhala, written questions)": "ආදර්ශ පිළිතුර (සිංහල, ලිඛිත ප්‍රශ්න)",
  "Source note (optional)": "මූලාශ්‍ර සටහන (විකල්ප)",
  "For your own records, e.g. who wrote it. Do not paste questions you do not have the right to reuse.":
    "ඔබේම වාර්තා සඳහා, උදා. එය ලියූ අය. නැවත භාවිත කිරීමට අයිතියක් නොමැති ප්‍රශ්න අලවන්න එපා.",
  "Students see a question only when it is published. A published multiple-choice question must keep two options and a correct answer.":
    "ප්‍රශ්නයක් ප්‍රකාශ කළ විට පමණක් සිසුන්ට පෙනේ. ප්‍රකාශිත බහුවරණ ප්‍රශ්නයක විකල්ප දෙකක් සහ නිවැරදි පිළිතුරක් තිබිය යුතුය.",
  "Create question": "ප්‍රශ්නය සාදන්න",

  // Website content and settings
  FAQs: "නිතර අසන ප්‍රශ්න",
  "Questions and answers on the homepage and FAQ page. Until one is published, the website shows six built-in answers.":
    "මුල් පිටුවේ සහ නිතර අසන ප්‍රශ්න පිටුවේ ප්‍රශ්න සහ පිළිතුරු. එකක් ප්‍රකාශ කරන තුරු වෙබ් අඩවිය ගොඩනඟා ඇති පිළිතුරු හයක් පෙන්වයි.",
  Manage: "කළමනාකරණය",
  Testimonials: "සිසු අදහස්",
  "Student quotes. Publishing requires recorded consent. The homepage section is hidden until one is published.":
    "සිසුන්ගේ උපුටා ගැනීම්. ප්‍රකාශ කිරීමට සටහන් කළ කැමැත්තක් අවශ්‍යයි. එකක් ප්‍රකාශ කරන තුරු මුල් පිටුවේ අංශය සැඟවී පවතී.",
  Gallery: "ගැලරිය",
  "Class photos for the gallery page.": "ගැලරි පිටුව සඳහා පන්ති ඡායාරූප.",
  "Create class": "පන්තිය සාදන්න",
  "0 new · 0 total": "නව 0 · මුළු 0",
};
