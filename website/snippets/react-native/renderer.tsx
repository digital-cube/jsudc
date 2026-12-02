// A renderer of your own: the rows drawn your way, the data view around them unchanged.
// #region renderer
import {
  createRendererRegistry,
  type RendererDefinition,
  type RendererProps,
} from "@jsudc/react-native";
import { tableRenderer } from "@jsudc/react-native/table";
import { InboxIcon } from "lucide-react-native";
import { FlatList, Pressable, Text } from "react-native";

function MessageList({ data, filtered, onClearFilters, mode }: RendererProps) {
  if (data.isLoading) return <Text>Loading…</Text>;
  if (data.rows.length === 0) {
    return filtered ? (
      <Pressable accessibilityRole="button" onPress={onClearFilters}>
        <Text>Clear filters</Text>
      </Pressable>
    ) : (
      <Text>No messages</Text>
    );
  }
  return (
    <FlatList
      data={data.rows}
      keyExtractor={(row) => row.__meta.id}
      renderItem={({ item }) => (
        <Text>
          {String(item.subject)} · {String(item.from)}
        </Text>
      )}
      onEndReached={() => {
        if (mode === "infinite" && data.hasNextPage) void data.fetchNextPage();
      }}
    />
  );
}

export const messageList: RendererDefinition = {
  name: "messages", // the name a view lists in available_renderers
  component: MessageList,
  icon: InboxIcon, // a component taking size and color
  labelKey: "TAB_MESSAGES", // APP.TAB_MESSAGES, through UdcProvider i18n={{ messages }}
  paging: true, // reads `data`: the list loads, the paging mode shows
  editMode: false,
};

export const renderers = createRendererRegistry(tableRenderer, messageList);
// #endregion renderer
