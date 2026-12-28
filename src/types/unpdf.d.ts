declare module "unpdf" {
  export function extractText(
    source: Uint8Array,
    options?: { mergePages?: boolean }
  ): Promise<{ totalPages: number; text: string }>;
}
