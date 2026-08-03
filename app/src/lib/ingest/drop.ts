// 드롭된 항목(파일·폴더 혼재)을 File[] 로 펼친다.
//
// `<input webkitdirectory>` 는 네이티브 대화상자가 **폴더 1개**만 받는다(`multiple` 무시).
// 폴더 여러 개를 한 번에 넣는 길은 드래그&드롭뿐이다 — 드롭된 DataTransferItem 을
// `webkitGetAsEntry()` 로 열어 디렉터리를 재귀 순회한다. 비표준 API지만 크로미움·사파리·
// 파이어폭스가 모두 지원한다.

/** 파일 1개를 꺼낸다. 읽지 못하면 null — 나머지 임포트를 막지 않는다. */
const entryFile = (e: FileSystemFileEntry) =>
  new Promise<File | null>((resolve) => e.file(resolve, () => resolve(null)))

/** readEntries 한 번의 결과. 실패는 빈 배열로 흘린다. */
const readBatch = (r: FileSystemDirectoryReader) =>
  new Promise<FileSystemEntry[]>((resolve) => r.readEntries(resolve, () => resolve([])))

/**
 * 드롭 경로에는 `webkitRelativePath` 가 비어 있다. 클러스터링·해시가 폴더 경로를 쓰므로
 * entry 의 fullPath 를 같은 이름의 자기 속성으로 덮어 씌워 폴더 선택과 모양을 맞춘다.
 * (File.prototype 의 getter 를 자기 속성이 가린다. 실패해도 파일명으로는 동작한다.)
 */
function withPath(f: File, path: string): File {
  try {
    Object.defineProperty(f, 'webkitRelativePath', { value: path, configurable: true })
  } catch {
    /* 무시 — 경로 없이 파일명만으로 처리된다 */
  }
  return f
}

async function walk(entry: FileSystemEntry, out: File[]): Promise<void> {
  if (entry.isFile) {
    const f = await entryFile(entry as FileSystemFileEntry)
    if (f) out.push(withPath(f, entry.fullPath.replace(/^\//, '')))
    return
  }
  if (!entry.isDirectory) return
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  // readEntries 는 한 번에 100개까지만 준다 — 빈 배열이 올 때까지 반복해야 전부 읽는다.
  for (;;) {
    const batch = await readBatch(reader)
    if (batch.length === 0) break
    for (const e of batch) await walk(e, out)
  }
}

export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  // ⚠️ DataTransferItemList 는 await 를 한 번 넘기면 비어버린다 → entry 를 **먼저** 다 꺼낸다.
  const entries = [...dt.items]
    .filter((it) => it.kind === 'file')
    .map((it) => it.webkitGetAsEntry())
    .filter((e): e is FileSystemEntry => !!e)

  if (entries.length === 0) return [...dt.files] // entry API 가 없으면 낱개 파일만이라도

  const out: File[] = []
  for (const e of entries) await walk(e, out)
  return out
}
