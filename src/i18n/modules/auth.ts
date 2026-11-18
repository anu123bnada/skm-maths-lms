import { defineMessages } from "./define";

/**
 * Strings for the Authentication module, available as `t.auth`.
 * Owner: Agent 02 (Authentication). Only that agent edits this file.
 */
export const auth = defineMessages(
  {
    moduleName: "Authentication",
    errors: {
      auth: "Sign-in failed. Please try again.",
      cancelled: "Google sign-in was cancelled. Choose “Continue with Google” to try again.",
      expired: "Your session has expired. Please sign in again.",
      deactivated:
        "This account has been deactivated. Contact the class office if you think this is a mistake.",
      profile:
        "Your account could not be set up. Please try again, or contact the class office if it keeps happening.",
    },
    staff: {
      title: "Staff & roles",
      lead: "Who can use the admin portal. Staff manage classes, students and content; admins can also manage fees, settings and these roles. Every change is recorded in the audit log.",
      listTitle: "Staff and admins",
      listEmpty: "No staff or admins yet.",
      you: "You",
      roles: { student: "Student", staff: "Staff", admin: "Admin" },
      active: "Active",
      inactive: "Deactivated",
      changeRole: "Role",
      saveRole: "Save role",
      deactivate: "Deactivate",
      reactivate: "Reactivate",
      selfNote: "Ask another admin to change your own account.",
      addTitle: "Give staff access",
      addLead:
        "The person must first sign in once with Google, using this email. Then give them a role here.",
      email: "Google account email",
      role: "Role",
      add: "Give access",
      inactiveTitle: "Deactivated accounts",
      inactiveLead:
        "Deactivated accounts are signed out and cannot sign in again until reactivated.",
      inactiveEmpty: "No deactivated accounts.",
      done: {
        role: "Role updated.",
        deactivated: "Account deactivated. They will be signed out on their next request.",
        reactivated: "Account reactivated.",
        added: "Access given.",
      },
      errors: {
        denied: "Only admins can change roles. Try signing in again.",
        invalid: "This account could not be found. Reload the page and try again.",
        self: "You cannot change your own role or deactivate yourself. Ask another admin.",
        email: "Enter a valid email address.",
        notFound: "No account uses this email. Ask them to sign in once with Google first.",
        lastAdmin: "At least one active admin must remain. Make someone else an admin first.",
        server: "The change could not be saved. Please try again.",
      },
    },
  },
  {
    moduleName: "සත්‍යාපනය",
    errors: {
      auth: "ඇතුල් වීම අසාර්ථක විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      cancelled: "Google හරහා ඇතුල් වීම අවලංගු කරන ලදී. නැවත උත්සාහ කිරීමට “Google සමඟ ඉදිරියට” තෝරන්න.",
      expired: "ඔබගේ සැසිය කල් ඉකුත් වී ඇත. කරුණාකර නැවත ඇතුල් වන්න.",
      deactivated: "මෙම ගිණුම අක්‍රිය කර ඇත. මෙය වැරදීමක් යැයි ඔබ සිතන්නේ නම් පන්ති කාර්යාලය අමතන්න.",
      profile: "ඔබගේ ගිණුම සැකසීමට නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න; දිගටම සිදුවේ නම් පන්ති කාර්යාලය අමතන්න.",
    },
    staff: {
      title: "කාර්ය මණ්ඩලය සහ භූමිකා",
      lead: "පරිපාලන ද්වාරය භාවිත කළ හැක්කේ කාටද යන්න. කාර්ය මණ්ඩලය පන්ති, සිසුන් සහ අන්තර්ගතය කළමනාකරණය කරයි; පරිපාලකයින්ට ගාස්තු, සැකසුම් සහ මෙම භූමිකා ද කළමනාකරණය කළ හැක. සෑම වෙනසක්ම විගණන සටහනේ සටහන් වේ.",
      listTitle: "කාර්ය මණ්ඩලය සහ පරිපාලකයින්",
      listEmpty: "තවම කාර්ය මණ්ඩලයක් හෝ පරිපාලකයින් නැත.",
      you: "ඔබ",
      roles: { student: "සිසුවා", staff: "කාර්ය මණ්ඩලය", admin: "පරිපාලක" },
      active: "සක්‍රිය",
      inactive: "අක්‍රිය කර ඇත",
      changeRole: "භූමිකාව",
      saveRole: "භූමිකාව සුරකින්න",
      deactivate: "අක්‍රිය කරන්න",
      reactivate: "නැවත සක්‍රිය කරන්න",
      selfNote: "ඔබගේම ගිණුම වෙනස් කිරීමට වෙනත් පරිපාලකයෙකුගෙන් ඉල්ලන්න.",
      addTitle: "කාර්ය මණ්ඩල ප්‍රවේශය දෙන්න",
      addLead:
        "එම පුද්ගලයා මුලින්ම මෙම ඊමේල් ලිපිනය සමඟ Google හරහා එක් වරක් ඇතුල් විය යුතුය. ඉන්පසු මෙහි භූමිකාවක් දෙන්න.",
      email: "Google ගිණුමේ ඊමේල් ලිපිනය",
      role: "භූමිකාව",
      add: "ප්‍රවේශය දෙන්න",
      inactiveTitle: "අක්‍රිය කළ ගිණුම්",
      inactiveLead: "අක්‍රිය කළ ගිණුම් ඉවත් කරනු ලබන අතර නැවත සක්‍රිය කරන තුරු ඇතුල් විය නොහැක.",
      inactiveEmpty: "අක්‍රිය කළ ගිණුම් නැත.",
      done: {
        role: "භූමිකාව යාවත්කාලීන කරන ලදී.",
        deactivated: "ගිණුම අක්‍රිය කරන ලදී. ඊළඟ ඉල්ලීමේදී ඔවුන් ඉවත් කරනු ලැබේ.",
        reactivated: "ගිණුම නැවත සක්‍රිය කරන ලදී.",
        added: "ප්‍රවේශය ලබා දෙන ලදී.",
      },
      errors: {
        denied: "භූමිකා වෙනස් කළ හැක්කේ පරිපාලකයින්ට පමණි. නැවත ඇතුල් වී උත්සාහ කරන්න.",
        invalid: "මෙම ගිණුම සොයාගත නොහැක. පිටුව නැවත පූරණය කර උත්සාහ කරන්න.",
        self: "ඔබට ඔබගේම භූමිකාව වෙනස් කිරීමට හෝ ඔබවම අක්‍රිය කිරීමට නොහැක. වෙනත් පරිපාලකයෙකුගෙන් ඉල්ලන්න.",
        email: "වලංගු ඊමේල් ලිපිනයක් ඇතුළත් කරන්න.",
        notFound: "මෙම ඊමේල් ලිපිනය සහිත ගිණුමක් නැත. මුලින්ම Google හරහා එක් වරක් ඇතුල් වන ලෙස ඔවුන්ට කියන්න.",
        lastAdmin: "අවම වශයෙන් එක් සක්‍රිය පරිපාලකයෙකු සිටිය යුතුය. මුලින්ම වෙනත් අයෙකු පරිපාලක කරන්න.",
        server: "වෙනස සුරැකීමට නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.",
      },
    },
  },
);
