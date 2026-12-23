import fs from 'node:fs'
import path from 'node:path'

const MODULE_ROOT = path.resolve(__dirname, '../..')
const ADAPTER_FILE = 'lib/time/zoneAdapter.ts'
const DATE_LIBRARY_IMPORT = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"](date-fns(?:\/[^'"]*)?|@date-fns\/[^'"]+|date-fns-tz(?:\/[^'"]*)?)['"]/
const IMPORT_SPECIFIER = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g
const ENGINE_ALLOWED_IMPORT = /^\.{1,2}\//
const SKIPPED_DIRECTORIES = new Set(['node_modules', 'dist', 'generated', 'migrations'])

function listSourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return SKIPPED_DIRECTORIES.has(entry.name) ? [] : listSourceFiles(entryPath)
    return /\.(ts|tsx)$/.test(entry.name) ? [entryPath] : []
  })
}

function relative(file: string): string {
  return path.relative(MODULE_ROOT, file).split(path.sep).join('/')
}

function importsOf(file: string): string[] {
  return [...fs.readFileSync(file, 'utf8').matchAll(IMPORT_SPECIFIER)].map((match) => match[1])
}

function isTestFile(file: string): boolean {
  return relative(file).includes('__tests__/')
}

describe('bookings import boundaries', () => {
  const sourceFiles = listSourceFiles(MODULE_ROOT)

  it('scans the module sources, the adapter among them', () => {
    expect(sourceFiles.length).toBeGreaterThan(10)
    expect(sourceFiles.map(relative)).toContain(ADAPTER_FILE)
  })

  it('imports the date libraries only in the zone adapter', () => {
    const offenders = sourceFiles
      .filter((file) => relative(file) !== ADAPTER_FILE)
      .filter((file) => DATE_LIBRARY_IMPORT.test(fs.readFileSync(file, 'utf8')))
      .map(relative)

    expect(offenders).toEqual([])
    expect(DATE_LIBRARY_IMPORT.test(fs.readFileSync(path.join(MODULE_ROOT, ADAPTER_FILE), 'utf8'))).toBe(true)
  })

  it('never uses the older third-party zone package', () => {
    const offenders = sourceFiles
      .filter((file) => importsOf(file).some((specifier) => specifier.startsWith('date-fns-tz')))
      .map(relative)

    expect(offenders).toEqual([])
  })

  it('lets no library type out of the adapter', () => {
    const adapterSource = fs.readFileSync(path.join(MODULE_ROOT, ADAPTER_FILE), 'utf8')

    expect(adapterSource).not.toMatch(/export\s+\*\s+from/)
    expect(adapterSource).not.toMatch(/export\s+(?:type\s+)?\{[^}]*\}\s+from\s+['"](?:date-fns|@date-fns)/)
    expect(adapterSource).not.toMatch(/TZDate/)
  })

  it('keeps the engine and the time helpers free of the database and the framework', () => {
    const pureFiles = sourceFiles.filter(
      (file) => /^lib\/(engine|time)\//.test(relative(file)) && !isTestFile(file),
    )
    const offenders = pureFiles.flatMap((file) =>
      importsOf(file)
        .filter((specifier) => relative(file) !== ADAPTER_FILE || !/^(date-fns|@date-fns\/)/.test(specifier))
        .filter((specifier) => !ENGINE_ALLOWED_IMPORT.test(specifier))
        .map((specifier) => `${relative(file)} -> ${specifier}`),
    )

    expect(pureFiles.length).toBeGreaterThan(8)
    expect(offenders).toEqual([])
  })

  it('keeps relative imports of the engine inside lib/engine and lib/time', () => {
    const offenders = sourceFiles
      .filter((file) => /^lib\/(engine|time)\//.test(relative(file)) && !isTestFile(file))
      .flatMap((file) =>
        importsOf(file)
          .filter((specifier) => ENGINE_ALLOWED_IMPORT.test(specifier))
          .map((specifier) => relative(path.resolve(path.dirname(file), specifier)))
          .filter((resolved) => !/^lib\/(engine|time)\//.test(resolved))
          .map((resolved) => `${relative(file)} -> ${resolved}`),
      )

    expect(offenders).toEqual([])
  })
})
