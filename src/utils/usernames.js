// Keep path components together, leaving trailing punctuation outside the mention.
export const mentionPattern = /@[\w@-]+(?:[./][\w@-]+)*/g

export function usernameFromPath(path) {
  return path.split(/[?#]/)[0].replace(/%2f/gi, '/').replace(/%40/gi, '@').replace(/\/$/, '')
}

export function isAuthorPath(parts) {
  const [domain, first, second] = parts
  if (!/^(?:[\w-]+\.)+[\w-]+$/.test(domain)) {
    return false
  }

  // A number directly after the domain is a post ID. Under /u/ etc. it can be a name.
  const slug = /^[\w-]+(?:\.[\w-]+)*$/
  if (parts.length === 2) {
    return slug.test(first) && !/^\d+$/.test(first)
  }
  return parts.length === 3 && /^(u|users?|authors?|people|members?|profiles?)$/i.test(first) && slug.test(second)
}
