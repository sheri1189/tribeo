import React from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { StateView } from '@/components/StateView';
import { EmptyState, type EmptyStateProps } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { colors } from '@/theme/colors';

type Query<T> = { data: T[] | undefined; isPending: boolean; isRefetching: boolean; error: unknown; refetch: () => unknown };

export type ListProps<T> = {
  query: Query<T>;
  keyOf: (item: T) => string;
  render: (item: T) => React.ReactElement;
  empty: Omit<EmptyStateProps, 'tone'>;
  header?: React.ReactElement;
  onEndReached?: () => void;
  inverted?: boolean;
};

/** A list of server data with loading, error, offline, empty and pull-to-refresh states. */
export function List<T>({ query, keyOf, render, empty, header, onEndReached, inverted }: ListProps<T>) {
  return (
    <View style={styles.flex}>
      <StateView loading={query.isPending} error={query.data ? null : query.error} onRetry={() => void query.refetch()} skeleton={<SkeletonList />}>
        <FlatList
          data={query.data ?? []}
          keyExtractor={keyOf}
          renderItem={({ item }) => render(item)}
          inverted={inverted && !!query.data?.length}
          ListHeaderComponent={header}
          ListEmptyComponent={<EmptyState {...empty} testID="state-empty" />}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
        />
      </StateView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, content: { gap: 8, paddingBottom: 24 } });
