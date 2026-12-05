const { createHash } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");

initializeApp();
const db = getFirestore();
const levels = ["Beginner", "Intermediate", "Advanced"];
const dayMs = 24 * 60 * 60 * 1000;

const users = db.collection("users");
const stats = db.collection("student_stats");
const admins = db.collection("admins");
const modules = db.collection("modules");
const quiz = db.collection("quiz_questions");
const questions = db.collection("questions");
const options = db.collection("question_options");
const deletedAccounts = db.collection("deleted_accounts");

function malaysiaDay(ms) {
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new HttpsError("invalid-argument", `Invalid ${label}.`);
  }
  return value;
}

function inputText(value, label, max, required = true) {
  const text = typeof value === "string" ? value.trim() : "";
  if ((required && !text) || text.length > max) {
    throw new HttpsError("invalid-argument", `Check the ${label} field (maximum ${max} characters).`);
  }
  return text;
}

function accuracy(correct, attempts) {
  return attempts ? Math.round(100 * correct / attempts) : 0;
}

function requireProfile(snapshot) {
  if (!snapshot.exists) {
    throw new HttpsError("failed-precondition", "Please complete your CodeClinic registration.");
  }
  return snapshot.data();
}

async function submitAttempt(uid, data) {
  const questionId = positiveInteger(data.question_id, "question ID");
  const optionId = positiveInteger(data.selected_option_id, "option ID");
  if (typeof data.attempt_id !== "string" || !/^[a-zA-Z0-9]{20}$/.test(data.attempt_id)) {
    throw new HttpsError("invalid-argument", "Invalid attempt ID.");
  }
  const timeSpent = Number.isSafeInteger(data.time_spent_seconds)
    ? Math.max(0, Math.min(data.time_spent_seconds, 86400))
    : 0;
  const profileRef = users.doc(uid);
  const statsRef = stats.doc(uid);
  const attemptRef = profileRef.collection("attempts").doc(data.attempt_id);
  const solvedRef = profileRef.collection("solved").doc(String(questionId));
  const publicRef = quiz.doc(String(questionId));
  const privateRef = questions.doc(String(questionId));
  const now = Date.now();
  const today = malaysiaDay(now);
  const yesterday = malaysiaDay(now - dayMs);

  return db.runTransaction(async (transaction) => {
    const [profile, summary, previous, solved, publicQuestion, privateQuestion] =
      await transaction.getAll(profileRef, statsRef, attemptRef, solvedRef, publicRef, privateRef);
    requireProfile(profile);
    if (previous.exists) {
      const attempt = previous.data();
      if (attempt.question_id !== questionId || attempt.selected_option_id !== optionId) {
        throw new HttpsError("already-exists", "This attempt has already been saved.");
      }
      return attempt.result;
    }
    if (!publicQuestion.exists || !privateQuestion.exists) {
      throw new HttpsError("not-found", "This question is no longer available.");
    }
    const view = publicQuestion.data();
    if (!view.options.some((item) => item.id === optionId)) {
      throw new HttpsError("invalid-argument", "Choose an option from this question.");
    }
    const answerRows = await transaction.get(options.where("question_id", "==", questionId));
    const correctOption = answerRows.docs.find((doc) => doc.get("is_correct") === true);
    const correctId = Number(correctOption?.id);
    if (!Number.isSafeInteger(correctId) || !view.options.some((item) => item.id === correctId)) {
      throw new HttpsError("failed-precondition", "This question needs a valid answer key.");
    }

    const current = summary.data() ?? {};
    const question = privateQuestion.data();
    const isCorrect = optionId === correctId;
    const firstCorrect = isCorrect && !solved.exists;
    const earned = firstCorrect ? (question.xp_reward ?? 50) : 0;
    const streak = current.last_active_date === today
      ? Math.max(1, current.streak_days ?? 0)
      : current.last_active_date === yesterday ? (current.streak_days ?? 0) + 1 : 1;
    const cutoff = malaysiaDay(now - 6 * dayMs);
    const dailyXp = Object.fromEntries(
      Object.entries(current.daily_xp ?? {}).filter(([date]) => date >= cutoff),
    );
    dailyXp[today] = (dailyXp[today] ?? 0) + earned;
    const totalXp = (current.xp ?? 0) + earned;
    const moduleStats = current.module_stats ?? {};
    const moduleKey = String(view.module_id);
    const moduleStat = moduleStats[moduleKey] ?? { attempts: 0, correct: 0 };
    moduleStats[moduleKey] = {
      attempts: moduleStat.attempts + 1,
      correct: moduleStat.correct + Number(isCorrect),
    };

    const result = {
      is_correct: isCorrect, xp_earned: earned, already_solved: solved.exists,
      total_xp: totalXp, streak_days: streak, correct_option_id: correctId,
      explanation: question.explanation ?? "",
      wrong_snippet: question.wrong_snippet ?? null,
      correct_snippet: question.correct_snippet ?? null,
    };
    transaction.create(attemptRef, {
      question_id: questionId, selected_option_id: optionId,
      time_spent_seconds: timeSpent, attempted_at: FieldValue.serverTimestamp(),
      question_code: view.question_code, module_title: view.module_title,
      difficulty: view.difficulty, is_correct: isCorrect, xp_earned: earned, result,
    });
    if (firstCorrect) transaction.create(solvedRef, { question_id: questionId });
    transaction.set(statsRef, {
      xp: totalXp, streak_days: streak, last_active_date: today, daily_xp: dailyXp,
      best_streak: Math.max(current.best_streak ?? 0, streak),
      attempts: (current.attempts ?? 0) + 1,
      correct: (current.correct ?? 0) + Number(isCorrect),
      exercises_done: (current.exercises_done ?? 0) + Number(firstCorrect),
      module_stats: moduleStats,
    });
    return result;
  });
}

function studentAlias(uid) {
  return `Student ${createHash("sha256").update(uid).digest("hex").slice(0, 8).toUpperCase()}`;
}

async function leaderboardRows(period) {
  const [summaries, roles] = await Promise.all([stats.get(), admins.select().get()]);
  const adminIds = new Set(roles.docs.map((doc) => doc.id));
  const cutoff = malaysiaDay(Date.now() - 6 * dayMs);
  return summaries.docs.filter((doc) => !adminIds.has(doc.id)).map((doc) => {
    const value = doc.data();
    const total = value.xp ?? 0;
    const xp = period === "all" ? total : Object.entries(value.daily_xp ?? {})
      .reduce((sum, [date, dayXp]) => sum + (date >= cutoff ? dayXp : 0), 0);
    return { uid: doc.id, xp, total };
  }).sort((a, b) => b.xp - a.xp || b.total - a.total || a.uid.localeCompare(b.uid));
}

async function leaderboard(uid, period) {
  const rows = await leaderboardRows(period);
  return rows.slice(0, 20).map((row, index) => ({
    rank: index + 1, is_me: row.uid === uid, full_name: studentAlias(row.uid), xp: row.xp,
  }));
}

async function profile(uid, email) {
  const ref = users.doc(uid);
  const [user, summary, recent, role, ranking] = await Promise.all([
    ref.get(), stats.doc(uid).get(),
    ref.collection("attempts").orderBy("attempted_at", "desc").limit(10).get(),
    admins.doc(uid).get(), leaderboardRows("all"),
  ]);
  const info = requireProfile(user);
  const value = summary.data() ?? {};
  const rank = ranking.findIndex((entry) => entry.uid === uid) + 1;
  const yesterday = malaysiaDay(Date.now() - dayMs);
  return {
    user: {
      ...info, firebase_uid: uid, email, role: role.exists ? "admin" : "student",
      xp: value.xp ?? 0,
      streak_days: value.last_active_date >= yesterday ? value.streak_days : 0,
      best_streak: value.best_streak ?? 0, rank: rank || null,
    },
    stats: {
      exercises_done: value.exercises_done ?? 0,
      accuracy: accuracy(value.correct ?? 0, value.attempts ?? 0),
    },
    recent_activity: recent.docs.map((doc) => ({
      question_code: doc.get("question_code"), module_title: doc.get("module_title"),
      difficulty: doc.get("difficulty"), is_correct: doc.get("is_correct"),
      xp_earned: doc.get("xp_earned"),
      attempted_at: doc.get("attempted_at").toDate().toISOString(),
    })),
    badges: [],
  };
}

async function updateProfile(uid, data) {
  const next = {
    full_name: inputText(data.full_name, "full name", 120),
    class_form: inputText(data.class_form, "class/form", 80),
    school_name: inputText(data.school_name, "school name", 120, false) || "SMK Seri Wangsa",
    student_code: inputText(data.student_code, "student ID", 60, false),
  };
  if (data.remove_picture === true) {
    next.profile_picture = FieldValue.delete();
  } else if (typeof data.profile_picture === "string") {
    const image = data.profile_picture;
    if (image.length > 700000 ||
        !/^(?:avatar:[1-4]|data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*)$/.test(image)) {
      throw new HttpsError("invalid-argument", "Choose a smaller image or a preset avatar.");
    }
    next.profile_picture = image;
  }
  await users.doc(uid).update(next);
}

async function adminDashboard() {
  const [moduleRows, publicRows, userRows, summaries, roles] = await Promise.all([
    modules.get(), quiz.get(),
    users.select("full_name", "class_form", "student_code").get(),
    stats.get(), admins.select().get(),
  ]);
  const byUser = new Map(summaries.docs.map((doc) => [doc.id, doc.data()]));
  const adminIds = new Set(roles.docs.map((doc) => doc.id));
  const today = malaysiaDay(Date.now());
  let correct = 0;
  let attempts = 0;
  const byModule = new Map();
  for (const summary of byUser.values()) {
    correct += summary.correct ?? 0;
    attempts += summary.attempts ?? 0;
    for (const [id, stats] of Object.entries(summary.module_stats ?? {})) {
      const total = byModule.get(id) ?? { attempts: 0, correct: 0 };
      total.attempts += stats.attempts;
      total.correct += stats.correct;
      byModule.set(id, total);
    }
  }
  const students = userRows.docs.filter((doc) => !adminIds.has(doc.id)).map((doc) => {
    const summary = byUser.get(doc.id) ?? {};
    return {
      ...doc.data(), xp: summary.xp ?? 0, streak_days: summary.streak_days ?? 0,
      last_active_date: summary.last_active_date ?? null,
    };
  }).sort((a, b) => b.xp - a.xp || a.full_name.localeCompare(b.full_name));
  return {
    overview: {
      total_students: students.length, total_questions: publicRows.size,
      avg_accuracy: accuracy(correct, attempts),
      active_today: students.filter((student) => student.last_active_date === today).length,
    },
    module_performance: moduleRows.docs.map((doc) => {
      const count = byModule.get(doc.id) ?? { attempts: 0, correct: 0 };
      return {
        id: Number(doc.id), title: doc.get("title"), slug: doc.get("slug"),
        attempts: count.attempts, accuracy: accuracy(count.correct, count.attempts),
      };
    }),
    questions: publicRows.docs.map((doc) => ({
      id: Number(doc.id), question_code: doc.get("question_code"),
      module_title: doc.get("module_title"), difficulty: doc.get("difficulty"),
      xp_reward: doc.get("xp_reward"), prompt: doc.get("prompt"),
    })).sort((a, b) => b.id - a.id),
    students,
  };
}

async function createQuestion(data) {
  const moduleId = positiveInteger(data.module_id, "module ID");
  if (!levels.includes(data.difficulty)) {
    throw new HttpsError("invalid-argument", "Choose a valid difficulty.");
  }
  if (!Array.isArray(data.options) || data.options.length < 2 || data.options.length > 6) {
    throw new HttpsError("invalid-argument", "Add between two and six options.");
  }
  const answerOptions = data.options.map((option) => ({
    option_text: inputText(option?.option_text, "option", 500),
    is_correct: option?.is_correct === true,
  }));
  if (answerOptions.filter((option) => option.is_correct).length !== 1) {
    throw new HttpsError("invalid-argument", "Select exactly one correct answer.");
  }
  const display = {
    question_code: inputText(data.question_code, "question code", 40),
    module_id: moduleId, difficulty: data.difficulty,
    xp_reward: [50, 100, 200][levels.indexOf(data.difficulty)],
    prompt: inputText(data.prompt, "prompt", 5000),
    pseudocode: inputText(data.pseudocode, "pseudocode", 5000, false),
    hint_text: inputText(data.hint_text, "hint", 1000, false) || null,
  };
  const privateFields = {
    explanation: inputText(data.explanation, "explanation", 5000),
    wrong_snippet: inputText(data.wrong_snippet, "wrong snippet", 5000, false) || null,
    correct_snippet: inputText(data.correct_snippet, "correct snippet", 5000, false) || null,
  };
  const sequence = db.collection("metadata").doc("question_sequence");
  await db.runTransaction(async (transaction) => {
    const module = await transaction.get(modules.doc(String(moduleId)));
    if (!module.exists) throw new HttpsError("not-found", "Module not found.");
    const counter = await transaction.get(sequence);
    const id = Math.max(Date.now(), (counter.get("last_id") ?? 0) + 1);
    const duplicate = await transaction.get(quiz.where("question_code", "==", display.question_code).limit(1));
    if (!duplicate.empty) throw new HttpsError("already-exists", "That question code already exists.");
    const publicOptions = answerOptions.map((option, index) => ({
      id: id * 10 + index + 1, option_text: option.option_text,
    }));
    transaction.set(sequence, { last_id: id });
    transaction.create(questions.doc(String(id)), { ...display, ...privateFields });
    transaction.create(quiz.doc(String(id)), {
      ...display, module_title: module.get("title"), module_slug: module.get("slug"),
      options: publicOptions,
    });
    for (const [index, option] of answerOptions.entries()) {
      transaction.create(options.doc(String(publicOptions[index].id)), {
        ...option, question_id: id,
      });
    }
  });
}

async function deleteQuestion(data) {
  const id = positiveInteger(data.question_id, "question ID");
  await db.runTransaction(async (transaction) => {
    const answerRows = await transaction.get(options.where("question_id", "==", id));
    transaction.delete(quiz.doc(String(id)));
    transaction.delete(questions.doc(String(id)));
    for (const option of answerRows.docs) transaction.delete(option.ref);
  });
}

async function handleRequest(request) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Please sign in.");
  const { action, ...data } = request.data ?? {};
  if (action === "submitAttempt") return submitAttempt(uid, data);
  if (action === "profile") return profile(uid, request.auth.token.email ?? "");
  if (action === "leaderboard") return { leaderboard: await leaderboard(uid, data.period) };
  if (action === "prepareAccountDeletion") {
    if (!Number.isFinite(request.auth.token.auth_time) ||
        Date.now() / 1000 - request.auth.token.auth_time > 300) {
      throw new HttpsError("failed-precondition", "Confirm your current password again.");
    }
    return {};
  }
  if (action === "updateProfile") {
    await updateProfile(uid, data);
    return profile(uid, request.auth.token.email ?? "");
  }
  if (!(await admins.doc(uid).get()).exists) {
    throw new HttpsError("permission-denied", "Admin access is required.");
  }
  if (action === "adminDashboard") return adminDashboard();
  if (action === "createQuestion") {
    await createQuestion(data);
    return {};
  }
  if (action === "deleteQuestion") {
    await deleteQuestion(data);
    return {};
  }
  throw new HttpsError("invalid-argument", "Unknown CodeClinic action.");
}

async function cleanupAccount(uid) {
  const profile = users.doc(uid);
    const batch = db.batch();
    batch.set(deletedAccounts.doc(uid), { deleted_at: FieldValue.serverTimestamp() });
    batch.delete(profile);
    batch.delete(stats.doc(uid));
    batch.delete(admins.doc(uid));
    await batch.commit();
    await db.recursiveDelete(profile);
  }

module.exports = { handleRequest, cleanupAccount };
