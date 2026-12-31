const MODULE_ROUTE =
  /^#\/(?:.+\/list\/(\d{4})\/(003|004)\/.*)?details\/(?:(\d{4})\/(003|004)\/)?SM\/(\d{8})\/?$/

export type UzhCatalogueSemester = {
  /** Academic year, so the spring semester 2027 belongs to 2026. */
  year: number
  term: 'autumn' | 'spring'
}

export type UzhCatalogueModule = {
  moduleId: string
  /** Null for links that show whichever semester the catalogue picks. */
  semester: UzhCatalogueSemester | null
}

/**
 * Reads a link to a module in the public UZH course catalogue. Also accepts
 * addresses copied from the module list, which UZH does not support as links.
 */
export function parseUzhCatalogueLink(link: string): UzhCatalogueModule | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  if (
    url.protocol !== 'https:' ||
    url.host !== 'studentservices.uzh.ch' ||
    !/^\/uzh\/anonym\/vvz(\/(index\.html)?)?$/.test(url.pathname)
  ) {
    return null
  }
  const match = MODULE_ROUTE.exec(url.hash)
  if (!match) return null
  const [, listYear, listTerm, ownYear, ownTerm, moduleId] = match
  const year = ownYear ?? listYear
  const term = ownTerm ?? listTerm
  return {
    moduleId: moduleId!,
    semester: year
      ? { year: Number(year), term: term === '003' ? 'autumn' : 'spring' }
      : null,
  }
}

/** Builds the link format that UZH documents for a module in one semester. */
export function buildUzhCatalogueLink(
  moduleId: string,
  { year, term }: UzhCatalogueSemester
) {
  const termCode = term === 'autumn' ? '003' : '004'
  return `https://studentservices.uzh.ch/uzh/anonym/vvz/index.html#/details/${year}/${termCode}/SM/${moduleId}`
}
