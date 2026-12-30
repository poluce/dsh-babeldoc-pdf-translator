/**
 * 测试用内存 DocStore：只实现 reading/tools 用到的方法，不碰文件系统。
 */
export function createFakeStore({ docs = [], original = {}, translations = {}, outlines = {} } = {}) {
  const meta = new Map(docs.map((doc) => [doc.id, { ...doc }]))
  const originalTexts = new Map(Object.entries(original))
  const translatedTexts = new Map(Object.entries(translations))
  const translatedPagesMap = new Map()
  for (const [id, byLang] of translatedTexts) {
    for (const [lang, pages] of Object.entries(byLang)) {
      if (!translatedPagesMap.has(id)) translatedPagesMap.set(id, new Map())
      translatedPagesMap.get(id).set(
        lang,
        Object.keys(pages)
          .map(Number)
          .sort((a, b) => a - b),
      )
    }
  }

  return {
    async getDocument(id) {
      return meta.get(id) || null
    },
    async listDocuments() {
      return docs.map((doc) => ({
        id: doc.id,
        name: doc.name,
        pages: doc.pages,
        size: doc.size ?? 0,
        updatedAt: doc.updatedAt ?? 0,
      }))
    },
    async translatedLanguages(id) {
      return [...(translatedPagesMap.get(id)?.keys() || [])].sort()
    },
    async translatedPages(id, lang) {
      return [...(translatedPagesMap.get(id)?.get(lang) || [])]
    },
    async extractText(id, pages, budget = 6000) {
      const all = originalTexts.get(id) || {}
      const result = {}
      for (const page of pages || []) {
        result[String(page)] = String(all[page] || '').slice(0, budget)
      }
      return result
    },
    async extractTranslatedText(id, pages, lang, budget = 6000) {
      const all = translatedTexts.get(id)?.[lang] || {}
      const result = {}
      for (const page of pages || []) {
        if (all[page] !== undefined) result[String(page)] = String(all[page]).slice(0, budget)
      }
      return result
    },
    async outline(id) {
      return outlines[id] || []
    },
  }
}
