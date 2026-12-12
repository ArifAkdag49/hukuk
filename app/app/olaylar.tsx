import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Screen } from "../src/components/Screen";
import { EmptyState, Notice } from "../src/components/States";
import { Icon, Pill, SectionTitle, T } from "../src/components/ui";
import { plain } from "../src/format";
import { useApp } from "../src/store/AppContext";
import { colors, courseColor, masteryColor, radius, shadow, space } from "../src/theme";
import type { Course, Question } from "../src/types";

/**
 * Olay çözme iki adımlı: önce dersler (her birinde kaç olay olduğu), sonra seçilen dersin olayları.
 * Tek uzun liste, aranan derse ulaşmak için çok kaydırma gerektiriyordu.
 */
export default function Olaylar() {
  const { course: courseParam } = useLocalSearchParams<{ course?: string }>();
  const { kb, attempts } = useApp();

  const lastScore = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of attempts) if (a.kind === "case" && typeof a.score === "number") m.set(a.question_id, a.score);
    return m;
  }, [attempts]);

  const casesByCourse = useMemo(() => {
    const m = new Map<string, Question[]>();
    for (const q of kb?.questions ?? []) {
      if (q.kind !== "case") continue;
      const list = m.get(q.course_id);
      if (list) list.push(q);
      else m.set(q.course_id, [q]);
    }
    return m;
  }, [kb]);

  if (!kb) return <Screen back title="Olay çözme"><EmptyState icon="cloud-download-outline" title="Bilgi bankası henüz inmedi" /></Screen>;

  const selected = courseParam ? kb.courseById.get(courseParam) : null;
  if (selected) {
    return <CourseCases course={selected} cases={casesByCourse.get(selected.id) ?? []} lastScore={lastScore} />;
  }

  const courses = kb.courses.filter((c) => c.is_active && (casesByCourse.get(c.id)?.length ?? 0) > 0);
  const total = courses.reduce((n, c) => n + (casesByCourse.get(c.id)?.length ?? 0), 0);
  const years = [...new Set(courses.map((c) => c.year))].sort((a, b) => b - a);

  return (
    <Screen back title="Olay çözme" subtitle={total > 0 ? `${courses.length} derste ${total} olay sorusu` : undefined}>
      <Notice tone="info" icon="wifi" text="Cevabın sunucuda puanlanır, internet gerekir. Yazdıkların gönderene kadar telefonunda taslak olarak saklanır." />
      {courses.length === 0 ? <EmptyState icon="gavel" title="Henüz olay sorusu yok" text="İçerik üretildiğinde olay soruları burada görünür." /> : null}
      {years.map((y) => (
        <View key={y}>
          <SectionTitle title={years.length > 1 ? `${y}. sınıf` : "Ders seç"} />
          <View style={{ gap: space.sm }}>
            {courses
              .filter((c) => c.year === y)
              .map((course) => {
                const list = casesByCourse.get(course.id) ?? [];
                const scores = list.map((q) => lastScore.get(q.id)).filter((s): s is number => s !== undefined);
                const avg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
                const mc = masteryColor(avg);
                const c = courseColor(course.id);
                return (
                  <Pressable
                    key={course.id}
                    onPress={() => router.push(`/olaylar?course=${course.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${course.name}: ${list.length} olay, ${scores.length} çözüldü`}
                    style={({ pressed }) => [styles.row, pressed && { opacity: 0.88 }]}
                  >
                    <View style={[styles.spine, { backgroundColor: c.main }]} />
                    <View style={{ flex: 1, gap: 6, paddingVertical: space.md }}>
                      <T v="bodyStrong">{course.name}</T>
                      <View style={styles.pills}>
                        <Pill label={`${list.length} olay`} color={c.deep} tint={c.tint} />
                        {scores.length > 0 ? (
                          <Pill label={`${scores.length} çözüldü, ort. ${avg}`} color={mc.deep} tint={mc.tint} />
                        ) : (
                          <Pill label="Henüz çözmedin" color={colors.inkSoft} tint={colors.surfaceAlt} />
                        )}
                      </View>
                    </View>
                    <Icon name="chevron-right" color={colors.muted} />
                  </Pressable>
                );
              })}
          </View>
        </View>
      ))}
    </Screen>
  );
}

function CourseCases({ course, cases, lastScore }: { course: Course; cases: Question[]; lastScore: Map<string, number> }) {
  const { kb } = useApp();
  const c = courseColor(course.id);
  const solved = cases.filter((q) => lastScore.has(q.id)).length;

  return (
    <Screen back title={course.name} subtitle={`${cases.length} olay, ${solved} çözüldü`} accent={c.main}>
      {cases.length === 0 ? <EmptyState icon="gavel" title="Bu derste olay sorusu yok" color={c.deep} tint={c.tint} /> : null}
      <View style={{ gap: space.sm }}>
        {cases.map((q, i) => {
          const topic = q.topic_id ? kb?.topicById.get(q.topic_id) : null;
          const s = lastScore.get(q.id);
          const mc = masteryColor(s ?? null);
          return (
            <Pressable key={q.id} onPress={() => router.push(`/olay/${q.id}`)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.88 }]}>
              <View style={[styles.spine, { backgroundColor: c.main }]} />
              <View style={{ flex: 1, gap: 6, paddingVertical: space.md }}>
                <T v="smallStrong" color={c.deep}>
                  {`Olay ${i + 1}`}
                  {topic ? `, ${topic.title}` : ""}
                </T>
                <T v="body" color={colors.inkSoft} numberOfLines={3}>
                  {plain(q.stem_md.replace(/^\s*\*\*Olay:\*\*\s*/i, ""), 180)}
                </T>
                {s !== undefined ? <Pill label={`Son puanın: ${s}`} color={mc.deep} tint={mc.tint} /> : <Pill label="Henüz çözmedin" color={colors.inkSoft} tint={colors.surfaceAlt} />}
              </View>
              <Icon name="chevron-right" color={colors.muted} />
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, paddingRight: space.md, overflow: "hidden", ...shadow.card },
  spine: { width: 8, alignSelf: "stretch" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
