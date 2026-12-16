import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { HudButton } from '../components/Hud.tsx';
import { HudText } from '../theme/Theme.tsx';
import type { useLibraryBrowser } from './useLibraryBrowser.ts';

export function LibraryCatalog({ model }: { model: ReturnType<typeof useLibraryBrowser> }) {
  const { nativeLandscape, s, colors, inputPalette } = model.presentation;
  const {
    visible,
    query,
    setQuery,
    resetPage,
    favoriteOnly,
    setFavoriteOnly,
    categories,
    setCategory,
    catalogPage,
    detail,
    setSelectedKey,
    favorites,
    category,
    setPage,
  } = model.catalog;
  const categoryChoices = categories.map((name) => (
    <Pressable
      key={name}
      accessibilityRole="button"
      accessibilityLabel={`Category ${name}`}
      accessibilityState={{ selected: category === name }}
      onPress={() => {
        setCategory(name);
        resetPage();
      }}
      style={[
        s.chip,
        nativeLandscape && { minHeight: 28 },
        { backgroundColor: category === name ? colors.primary : colors.panel },
      ]}
    >
      <HudText
        style={{
          fontSize: 12,
          color: category === name ? colors.onPrimary : colors.text,
        }}
      >
        {name}
      </HudText>
    </Pressable>
  ));

  return (
    <View
      style={{
        flex: nativeLandscape ? 1.8 : 1,
        minWidth: 0,
        gap: nativeLandscape ? 4 : 10,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          nativeID="hud-library-search"
          accessibilityLabel="Search library"
          placeholder="Search library"
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            resetPage();
          }}
          autoCapitalize="none"
          cursorColor={inputPalette.caret}
          selectionColor={inputPalette.selection}
          placeholderTextColor={inputPalette.placeholder}
          style={[
            s.search,
            nativeLandscape && {
              minHeight: 32,
              height: 32,
              paddingVertical: 4,
            },
          ]}
        />
        <HudButton
          primary={favoriteOnly}
          label={favoriteOnly ? 'All items' : 'Favorites'}
          onPress={() => {
            setFavoriteOnly(!favoriteOnly);
            resetPage();
          }}
          style={[
            s.smallButton,
            {
              minHeight: nativeLandscape ? 32 : 40,
              height: nativeLandscape ? 32 : 40,
            },
          ]}
        />
      </View>
      {nativeLandscape ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={[s.categories, { flexWrap: 'nowrap' }]}
          accessibilityLabel="Library categories"
        >
          {categoryChoices}
        </ScrollView>
      ) : (
        <View style={s.categories} accessibilityLabel="Library categories">
          {categoryChoices}
        </View>
      )}
      <View style={[s.grid, nativeLandscape && { gap: 4 }]} accessibilityLabel="Library choices">
        {catalogPage.items.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={`Select ${item.name}`}
            accessibilityState={{ selected: detail?.key === item.key }}
            onPress={() => setSelectedKey(item.key)}
            style={[
              s.choice,
              nativeLandscape && {
                width: '30%',
                flexGrow: 0,
                minHeight: 28,
                height: 28,
                paddingVertical: 1,
                paddingHorizontal: 4,
                gap: 0,
                justifyContent: 'center',
              },
              {
                borderColor: detail?.key === item.key ? colors.primary : colors.line,
                backgroundColor: detail?.key === item.key ? colors.panelRaised : colors.panel,
              },
            ]}
          >
            <HudText
              kind="heading"
              numberOfLines={2}
              style={{
                fontSize: nativeLandscape ? 12 : 16,
                ...(nativeLandscape ? { letterSpacing: 0.5, lineHeight: 13 } : {}),
              }}
            >
              {item.name}
              {nativeLandscape && favorites.includes(item.key) ? ' ★' : ''}
            </HudText>
            {!nativeLandscape && (
              <HudText muted style={{ fontSize: 11 }}>
                {item.category}
                {favorites.includes(item.key) ? ' · ★' : ''}
              </HudText>
            )}
          </Pressable>
        ))}
        {!visible.length && (
          <HudText muted>No matching items. Try another category or search.</HudText>
        )}
      </View>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <HudButton
          label="Previous page"
          disabled={catalogPage.page === 0}
          style={[s.smallButton, nativeLandscape && { minHeight: 24, paddingVertical: 2 }]}
          onPress={() => {
            setPage(catalogPage.page - 1);
            setSelectedKey('');
          }}
        />
        <HudText kind="mono" style={{ fontSize: 12 }}>
          {catalogPage.pages ? `${catalogPage.page + 1} / ${catalogPage.pages}` : '0 / 0'}
        </HudText>
        <HudButton
          label="Next page"
          disabled={!catalogPage.pages || catalogPage.page === catalogPage.pages - 1}
          style={[s.smallButton, nativeLandscape && { minHeight: 24, paddingVertical: 2 }]}
          onPress={() => {
            setPage(catalogPage.page + 1);
            setSelectedKey('');
          }}
        />
      </View>
    </View>
  );
}
