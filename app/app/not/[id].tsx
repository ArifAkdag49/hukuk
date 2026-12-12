import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { api, errorText } from "../../src/api";
import { confirm } from "../../src/confirm";
import { Markdown } from "../../src/components/Markdown";
import { NoteStatusPill } from "../../src/components/NoteStatus";
import { HeaderButton, Screen } from "../../src/components/Screen";
import { EmptyState, ErrorState, LoadingState, Notice } from "../../src/components/States";
import { Bar, Button, Card, Gap, Icon, Row, SectionTitle, T, type IconName } from "../../src/components/ui";
import { formatDate } from "../../src/format";
import { useApp } from "../../src/store/AppContext";
import { colors, courseColor, radius, shadow, space } from "../../src/theme";
import type { NoteDetail, Question } from "../../src/types";

export default function NotDetay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { kb, syncNow } = useApp();
  const [note, setNote] = useState<NoteDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const n = await api.getNote(String(id));
      setNote((prev) => {
        // İşlem yeni bittiyse bilgi bankasını yenile (nottan üretilen sorular/kartlar gelsin)
        if (prev?.status === "processing" && n.status === "ready") void syncNow();
        return n;
      });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [id, syncNow]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (note?.status !== "processing") return;
    const t = setTimeout(() => void load(), 4000);
    return () => clearTimeout(t);
  }, [note, load]);

  async function remove() {
    if (!note) return;
    const ok = await confirm("Not silinsin mi?", `"${note.title}" ve ondan üretilen sorular ile kartlar silinecek.`, "Sil", true);
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteNote(note.id);
      void syncNow();
      router.back();
    } catch (e) {
      setError(errorText(e));
      setDeleting(false);
    }
  }

  function askAssistant() {
    if (note) router.push(`/sohbet/yeni?note=${note.id}`);
  }

  if (!note) {
    return (
      <Screen back title="Not">
        {error ? <ErrorState text={error} onRetry={() => void load()} /> : <LoadingState text="Not getiriliyor…" />}
      </Screen>
    );
  }

  const c = courseColor(note.course_id);
  const course = kb?.courseById.get(note.course_id);
  const mcqs = note.questions.filter((q) => q.kind === "mcq" && q.options && q.correct_option !== null);
  const startQuiz = () => router.push(`/quiz?scope=note&id=${note.id}`);
  const startCards = () => router.push(`/kartlar?note=${note.id}`);
  const right = <HeaderButton icon="trash-can-outline" label="Notu sil" color={colors.danger} onPress={() => void remove()} />;

  return (
    <Screen
      back
      title={note.title}
      subtitle={[course?.name, formatDate(note.created_at)].filter(Boolean).join(", ")}
      accent={c.main}
      right={right}
      footer={
        note.status === "ready" ? (
          <View style={styles.footer}>
            {mcqs.length > 0 ? <Button label="Quiz çöz" icon="help-circle-outline" style={styles.footerBtn} onPress={startQuiz} /> : null}
            {note.flashcards.length > 0 ? (
              <Button label="Kartları çalış" icon="cards-outline" kind="secondary" style={styles.footerBtn} onPress={startCards} />
            ) : (
              <Button label="Asistana sor" icon="chat-question-outline" kind="secondary" style={styles.footerBtn} onPress={askAssistant} />
            )}
          </View>
        ) : null
      }
    >
      <NoteStatusPill status={note.status} />
      <Gap h={space.md} />
      {deleting ? <LoadingState text="Siliniyor…" /> : null}
      {error ? <Notice tone="danger" text={error} /> : null}

      {note.status === "processing" ? (
        <Card style={{ alignItems: "center", gap: space.sm, paddingVertical: space.xxl }}>
          <ActivityIndicator size="large" color={c.main} />
          <T v="subheading">Notun işleniyor</T>
          <T v="body" color={colors.inkSoft} style={{ textAlign: "center" }}>
            Metni okuyup özetliyoruz, bilgi bankasıyla karşılaştırıyor ve sorular hazırlıyoruz. 10 sayfalık bir not genelde 2 dakikadan kısa sürer. Bu sayfadan çıkabilirsin.
          </T>
        </Card>
      ) : null}

      {note.status === "failed" ? (
        <>
          <Notice tone="danger" text={note.error ?? "Not okunamadı."} />
          <Gap h={space.md} />
          <Button label="Yeniden yükle" icon="upload" onPress={() => router.replace("/not-yukle")} />
        </>
      ) : null}

      {note.status === "ready" ? (
        <>
          <Card>
            <Row>
              <Icon name="text-short" color={c.deep} />
              <T v="subheading" color={c.deep}>
                Özet
              </T>
            </Row>
            <Gap h={space.xs} />
            {note.summary_md ? <Markdown reading accent={c.main}>{note.summary_md}</Markdown> : <T v="body" color={colors.muted}>Özet yok.</T>}
          </Card>
          <Gap h={space.sm} />
          <Pressable onPress={askAssistant} accessibilityRole="button" style={({ pressed }) => [styles.ask, { borderColor: c.tint }, pressed && { opacity: 0.85 }]}>
            <Icon name="chat-question-outline" color={c.deep} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong" color={c.deep}>
                Kafana takılan bir yer mi var?
              </T>
              <T v="small" color={colors.inkSoft}>
                Bu not üzerinden asistana sor; cevabı notuna dayandırır.
              </T>
            </View>
            <Icon name="chevron-right" color={colors.muted} />
          </Pressable>

          <SectionTitle title="Çelişki uyarıları" />
          {note.contradictions.length === 0 ? (
            <Notice tone="success" text="Notunda bilgi bankasıyla çelişen bir ifade bulunmadı." />
          ) : (
            <View style={{ gap: space.sm }}>
              {note.contradictions.map((k, i) => (
                <View key={i} style={styles.contra}>
                  <Row>
                    <Icon name="alert" color={colors.warningDeep} />
                    <T v="subheading" color={colors.warningDeep}>
                      Kontrol et
                    </T>
                  </Row>
                  <View style={styles.quote}>
                    <T v="reading" color={colors.inkSoft}>
                      “{k.quote}”
                    </T>
                  </View>
                  <T v="body">{k.problem}</T>
                  <View style={styles.suggest}>
                    <Icon name="lightbulb-on-outline" size={20} color={colors.successDeep} />
                    <T v="body" color={colors.successDeep} style={{ flex: 1 }}>
                      {k.suggestion}
                    </T>
                  </View>
                </View>
              ))}
            </View>
          )}

          <SectionTitle title="Eşleşen konular" />
          {note.topics.length === 0 ? (
            <EmptyState icon="link-variant-off" title="Eşleşen konu bulunamadı" color={c.deep} tint={c.tint} />
          ) : (
            <Card padded={false} style={{ padding: space.xs }}>
              {note.topics.map((t) => {
                const pct = Math.round(t.confidence * 100);
                return (
                  <Pressable key={t.topic_id} onPress={() => router.push(`/konu/${t.topic_id}`)} accessibilityRole="button" style={({ pressed }) => [styles.topic, pressed && { opacity: 0.8 }]}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <T v="bodyStrong">{t.title}</T>
                      <Bar value={pct} color={c.main} track={c.tint} />
                    </View>
                    <T v="smallStrong" color={c.deep}>
                      %{pct}
                    </T>
                    <Icon name="chevron-right" color={colors.muted} />
                  </Pressable>
                );
              })}
            </Card>
          )}

          <SectionTitle title="Bu notla çalış" />
          {mcqs.length === 0 && note.flashcards.length === 0 ? (
            <Notice tone="info" text="Bu nottan soru ya da kart çıkarılamadı. Asistana sorarak notun üzerinden çalışabilirsin." />
          ) : (
            <View style={{ gap: space.sm }}>
              {mcqs.length > 0 ? (
                <StudyTile icon="help-circle-outline" title="Quiz çöz" text={`Nottan hazırlanan ${mcqs.length} çoktan seçmeli soru`} color={c.main} deep={c.deep} tint={c.tint} onPress={startQuiz} />
              ) : null}
              {note.flashcards.length > 0 ? (
                <StudyTile icon="cards-outline" title="Kartları çalış" text={`${note.flashcards.length} tekrar kartı; çevir, ne kadar bildiğini işaretle`} color={c.main} deep={c.deep} tint={c.tint} onPress={startCards} />
              ) : null}
            </View>
          )}
          <Gap h={space.sm} />
          <T v="small" color={colors.muted}>
            Bu sorular ve kartlar normal quiz ve kart akışına da katılır.
          </T>

          {mcqs.length > 0 ? (
            <>
              <SectionTitle title="Sorular ve cevaplar" />
              <T v="small" color={colors.muted}>
                Cevabı görmek için soruya dokun.
              </T>
              <Gap h={space.xs} />
              <View style={{ gap: space.sm }}>
                {mcqs.map((q, i) => (
                  <QuestionItem key={q.id} q={q} n={i + 1} color={c.main} deep={c.deep} tint={c.tint} />
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function StudyTile({ icon, title, text, color, deep, tint, onPress }: { icon: IconName; title: string; text: string; color: string; deep: string; tint: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
      <View style={[styles.tileIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={26} color={deep} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyStrong" color={deep}>
          {title}
        </T>
        <T v="small" color={colors.inkSoft}>
          {text}
        </T>
      </View>
      <Icon name="chevron-right" color={color} />
    </Pressable>
  );
}

/** Nottan üretilen soru: dokununca doğru şık ve açıklama açılır. */
function QuestionItem({ q, n, color, deep, tint }: { q: Question; n: number; color: string; deep: string; tint: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      onPress={() => setOpen((o) => !o)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityHint={open ? "Cevabı gizler" : "Cevabı gösterir"}
      style={({ pressed }) => [styles.qItem, pressed && { opacity: 0.9 }]}
    >
      <Row gap={space.xs} style={{ alignItems: "flex-start" }}>
        <View style={[styles.qNum, { backgroundColor: tint }]}>
          <T v="smallStrong" color={deep}>
            {n}
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <Markdown accent={color}>{q.stem_md}</Markdown>
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} color={colors.muted} />
      </Row>
      {open ? (
        <View style={{ gap: space.xs, marginTop: space.sm }}>
          {(q.options ?? []).map((opt, i) => {
            const right = i === q.correct_option;
            return (
              <View key={i} style={[styles.qOpt, right && { backgroundColor: colors.successTint, borderColor: colors.success }]}>
                <T v="smallStrong" color={right ? colors.successDeep : colors.muted}>
                  {LETTERS[i]})
                </T>
                <T v="body" color={right ? colors.successDeep : colors.inkSoft} style={{ flex: 1 }}>
                  {opt}
                </T>
                {right ? <Icon name="check-circle" size={22} color={colors.success} /> : null}
              </View>
            );
          })}
          {q.explanation_md ? (
            <View style={[styles.qExplain, { backgroundColor: tint }]}>
              <Markdown accent={color}>{q.explanation_md}</Markdown>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, minHeight: 72, ...shadow.card },
  tileIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  qItem: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, ...shadow.card },
  qNum: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 2 },
  qOpt: { flexDirection: "row", alignItems: "center", gap: space.xs, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, padding: space.sm },
  qExplain: { borderRadius: radius.md, padding: space.sm },
  contra: { backgroundColor: colors.warningTint, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  quote: { borderLeftWidth: 4, borderLeftColor: colors.warning, paddingLeft: space.md },
  suggest: { flexDirection: "row", gap: space.xs, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.sm, alignItems: "flex-start" },
  footer: { flexDirection: "row", gap: space.sm, width: "100%", maxWidth: 720, alignSelf: "center" },
  footerBtn: { flex: 1, paddingHorizontal: space.sm },
  ask: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderWidth: 1.5, borderRadius: radius.lg, padding: space.md, minHeight: 64 },
  topic: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, minHeight: 60, borderRadius: radius.md },
});
