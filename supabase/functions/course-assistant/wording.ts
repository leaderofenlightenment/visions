// Editorial language for the learner edition and the assistant.
const namesOrUrls = /(?:https?:\/\/|mailto:)[^\s<>\])]+|\b(?:Lord\s+Jesus\s+Christ|Jesus\s+(?:Christ|of\s+Nazareth)|Christ\s+Jesus|Jesus|Christ)\b/gi

export function courseWording(text: string) {
  return text.replace(namesOrUrls, match => /^(?:https?:\/\/|mailto:)/i.test(match) ? match : 'God')
}

export function removePrivateCourseLinks(markdown: string, canRead: (id: string) => boolean) {
  return markdown.replace(/!?\[[^\]\n]*\]\(<?#course-material=([0-9a-f]{32})>?\)/gi,
    (link, id: string) => canRead(id.toLowerCase()) ? link : '')
}
