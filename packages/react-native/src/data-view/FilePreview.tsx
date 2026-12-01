// A file of a folder listing, previewed (React Native 16/19, spec 2026-11-30 §5.5): a tap on a file
// row of a view with `folder_options.preview` opens this sheet. The file is read from
// `GET /udc/files/blob` (`blobUrl`) through the client's `fetch` with its headers
// (`UdcClient.getRaw`), so a host's auth header reaches it as it reaches every action; the web's
// text preview uses a bare `fetch` and its image an `<img src>`, neither of which can carry one.
// An image is drawn in place from the bytes read (a data URI; an SVG through react-native-svg), a
// text in a monospaced scroll view; a file over the server's limit (413) and one with no preview
// (any other refusal, or a failed read) say so differently.

import type { Row } from "@jsudc/core";
import { useUdcClient } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useQuery } from "@tanstack/react-query";
import { FileWarningIcon } from "lucide-react-native";
import { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { useNativeUiKit } from "../kit/context.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { type FilePreviewContent, PreviewError, readPreview } from "./preview.js";

/**
 * The preview sheet of one file row (`row: null`: closed). The title is the file's path.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FilePreview({
  collection,
  row,
  pathField,
  onClose,
}: {
  collection: string;
  row: Row | null;
  pathField: string;
  onClose: () => void;
}) {
  const { Sheet } = useNativeUiKit();
  const path = row ? String(row[pathField] ?? "") : "";
  return (
    <Sheet testID="file-preview" open={row !== null} onClose={onClose} title={path} maxHeight={0.9}>
      {row ? <PreviewBody collection={collection} path={path} /> : null}
    </Sheet>
  );
}

function PreviewBody({ collection, path }: { collection: string; path: string }) {
  const { Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const client = useUdcClient();
  const file = useQuery({
    queryKey: ["udc", "blob", collection, path],
    queryFn: ({ signal }) => readPreview(client, collection, path, signal),
    retry: false,
    staleTime: 30_000,
  });
  if (file.isPending) {
    return (
      <View testID="preview-loading" style={styles.loading}>
        <Skeleton height={160} />
      </View>
    );
  }
  if (file.error) {
    const tooLarge = file.error instanceof PreviewError && file.error.reason === "too_large";
    return (
      <View
        testID={tooLarge ? "preview-too-large" : "preview-unavailable"}
        style={[styles.failure, { backgroundColor: c.muted, borderRadius: theme.radius }]}
      >
        <FileWarningIcon size={18} color={tooLarge ? c.semWarning : c.mutedForeground} />
        <Text style={[styles.failureText, { color: c.mutedForeground }]}>
          {t("APP", tooLarge ? "PREVIEW_TOO_LARGE" : "PREVIEW_UNAVAILABLE")}
        </Text>
      </View>
    );
  }
  const content = file.data;
  if (content.kind === "text") {
    const mono = fontFamilyOf(theme, "mono");
    return (
      <ScrollView
        testID="preview-text-scroll"
        horizontal={false}
        nestedScrollEnabled
        style={[styles.textBox, { backgroundColor: c.muted, borderRadius: theme.radius }]}
      >
        {/* One text per line: a long file is not one huge text node, and a flow reads a line. */}
        <View testID="preview-text" style={styles.textInner}>
          {content.text
            .replace(/\n$/, "")
            .split("\n")
            .map((line, i) => (
              <Text
                // biome-ignore lint/suspicious/noArrayIndexKey: a line is its number
                key={i}
                selectable
                style={[styles.text, { color: c.foreground, fontFamily: mono }]}
              >
                {line || " "}
              </Text>
            ))}
        </View>
      </ScrollView>
    );
  }
  return <PreviewImage path={path} content={content} />;
}

/** An image at its natural size, never wider than the sheet; its size said to a flow. */
function PreviewImage({
  path,
  content,
}: {
  path: string;
  content: Extract<FilePreviewContent, { kind: "image" | "svg" }>;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { width: screen } = useWindowDimensions();
  const room = screen - 64;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const label = size ? `${path}, ${size.width} × ${size.height}` : path;
  const box = [styles.imageBox, { backgroundColor: c.muted, borderRadius: theme.radius }];
  if (content.kind === "svg") {
    return (
      <View style={box}>
        <View testID="preview-image" accessible accessibilityRole="image" accessibilityLabel={path}>
          <SvgXml xml={content.xml} width={room} height={room * 0.75} />
        </View>
      </View>
    );
  }
  const shown = size
    ? (() => {
        const scale = Math.min(1, room / size.width);
        return { width: size.width * scale, height: size.height * scale };
      })()
    : { width: room, height: room * 0.6 };
  return (
    <View style={box}>
      <Image
        testID="preview-image"
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        source={{ uri: content.uri }}
        resizeMode="contain"
        onLoad={(e) => {
          const s = e.nativeEvent.source;
          if (s?.width && s.height) setSize({ width: s.width, height: s.height });
        }}
        style={shown}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: 8 },
  failure: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  failureText: { flex: 1, fontSize: 14 },
  textBox: { maxHeight: 480 },
  textInner: { padding: 12 },
  text: { fontSize: 12, lineHeight: 18 },
  imageBox: { alignItems: "center", justifyContent: "center", padding: 16 },
});
