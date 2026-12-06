// משתנה בטקסט הודעה בטבלת התכנים: {{שאלון}} מוחלף ברגע השליחה בלינק השאלון של שבוע ההודעה.
export const QUESTIONNAIRE_PLACEHOLDER = '{{שאלון}}'

export function resolveQuestionnairePlaceholder(bodyText: string, url: string): string {
  // split/join ולא replace: כל המופעים, וללא פרשנות של תבניות $ בתוך ה-URL.
  return bodyText.split(QUESTIONNAIRE_PLACEHOLDER).join(url)
}
