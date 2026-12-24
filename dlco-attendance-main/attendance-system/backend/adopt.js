/*
 * When an admin's account is deleted, their classes and subjects stay behind with
 * no owner: the teachers still see the students, but no admin does. Once a teacher
 * is on an admin's staff, that admin takes over the ownerless classes they work in.
 */
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Point the class's subjects (assignments, periods, marks) at the admin's own copies. */
async function moveSubjects(db, adminId, classId) {
  const asg = await run(db.from('teaching_assignments').select('subject_id, teacher_id').eq('class_id', classId));
  const students = await run(db.from('students').select('id').eq('class_id', classId));
  const marks = [];
  for (let i = 0; i < students.length; i += 100) {
    marks.push(...await run(db.from('attendance').select('subject_id').in('student_id', students.slice(i, i + 100).map((s) => s.id))));
  }
  const ids = [...new Set([...asg, ...marks].map((x) => x.subject_id).filter(Boolean))];
  if (!ids.length) return;

  const old = (await run(db.from('subjects').select('*').in('id', ids))).filter((s) => s.admin_id !== adminId);
  for (const s of old) {
    await run(db.from('subjects').upsert(
      { code: s.code, name: s.name, short_name: s.short_name, color: s.color, admin_id: adminId, created_by: adminId },
      { onConflict: 'admin_id,code', ignoreDuplicates: true }
    ));
    const mine = await run(db.from('subjects').select('id').eq('admin_id', adminId).eq('code', s.code).single());
    const a = asg.find((x) => x.subject_id === s.id);
    if (a) {
      // Periods reference the assignment, so the new one has to exist before they move.
      await run(db.from('teaching_assignments').upsert(
        { class_id: classId, subject_id: mine.id, teacher_id: a.teacher_id },
        { onConflict: 'class_id,subject_id', ignoreDuplicates: true }
      ));
      await run(db.from('timetable_slots').update({ subject_id: mine.id }).eq('class_id', classId).eq('subject_id', s.id));
    }
    for (let i = 0; i < students.length; i += 100) {
      await run(db.from('attendance').update({ subject_id: mine.id }).eq('subject_id', s.id).in('student_id', students.slice(i, i + 100).map((x) => x.id)));
    }
    if (a) await run(db.from('teaching_assignments').delete().eq('class_id', classId).eq('subject_id', s.id));
  }
}

/**
 * Give this admin the ownerless classes the teacher works in. A class shared with
 * another admin's teacher is left alone. Safe to run again. Returns the class names.
 */
async function adoptClasses(db, adminId, teacherId) {
  const links = await run(db.from('class_teachers').select('class_id').eq('teacher_id', teacherId));
  if (!links.length) return [];
  const orphans = await run(db.from('classes').select('id, name').in('id', links.map((l) => l.class_id)).is('admin_id', null));
  if (!orphans.length) return [];

  const taken = new Set((await run(db.from('classes').select('name').eq('admin_id', adminId))).map((c) => c.name));
  const adopted = [];
  for (const c of orphans) {
    const staff = await run(db.from('class_teachers').select('teacher_id').eq('class_id', c.id));
    const rows = await run(db.from('teachers').select('admin_id').in('id', staff.map((x) => x.teacher_id)));
    if (rows.some((t) => t.admin_id && t.admin_id !== adminId)) continue;

    // The admin may already have a class with this name; keep both.
    let name = c.name;
    for (let n = 2; taken.has(name); n++) name = `${c.name} (${n})`;
    await moveSubjects(db, adminId, c.id);
    await run(db.from('classes').update({ admin_id: adminId, name }).eq('id', c.id).is('admin_id', null));
    taken.add(name);
    adopted.push(name);
  }
  return adopted;
}

module.exports = { adoptClasses };
