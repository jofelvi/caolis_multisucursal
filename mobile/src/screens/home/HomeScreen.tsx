import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Image,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { categoryService, productService } from '../../services';
import { Category, Product } from '../../types';
import { useAuthStore, useCartStore } from '../../store';
import { CategoryCard, SearchBar, FloatingCartButton } from '../../components';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, BORDER_RADIUS, SHADOWS } from '../../constants';

interface HomeScreenProps {
  navigation: {
    navigate: (screen: string, params?: Record<string, unknown>) => void;
  };
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [filteredCategories, setFilteredCategories] = useState<Category[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { customer } = useAuthStore();
  const { addItem, items: cartItems } = useCartStore();

  // Animaciones de entrada
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const headerSlideY = useRef(new Animated.Value(-20)).current;
  const bannerScale = useRef(new Animated.Value(0.94)).current;

  // Stagger categorías (máx 20 slots)
  const catOpacity = useRef(Array.from({ length: 20 }, () => new Animated.Value(0))).current;
  const catSlideY = useRef(Array.from({ length: 20 }, () => new Animated.Value(18))).current;

  const runEntrance = (categoryCount: number) => {
    catOpacity.forEach((a) => a.setValue(0));
    catSlideY.forEach((a) => a.setValue(18));

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.spring(headerSlideY, { toValue: 0, tension: 60, friction: 11, useNativeDriver: true }),
      Animated.spring(bannerScale, { toValue: 1, tension: 55, friction: 11, useNativeDriver: true }),
      // Stagger de categorías
      Animated.sequence([
        Animated.delay(300),
        Animated.stagger(70,
          Array.from({ length: Math.min(categoryCount, 20) }, (_, i) =>
            Animated.parallel([
              Animated.timing(catOpacity[i], {
                toValue: 1, duration: 300,
                easing: Easing.out(Easing.ease), useNativeDriver: true,
              }),
              Animated.spring(catSlideY[i], { toValue: 0, tension: 65, friction: 12, useNativeDriver: true }),
            ])
          )
        ),
      ]),
    ]).start();
  };

  const loadData = async () => {
    try {
      const [categoriesData, productsData] = await Promise.all([
        categoryService.getActiveCategories(),
        productService.getActiveProducts(),
      ]);
      setCategories(categoriesData);
      setFilteredCategories(categoriesData);
      setAllProducts(productsData);
      runEntrance(categoriesData.length);
    } catch (error) {
      console.error('Error cargando datos del menú:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query === '') {
      setFilteredCategories(categories);
      setFilteredProducts([]);
    } else {
      setFilteredCategories(categories.filter((cat) => cat.name.toLowerCase().includes(query)));
      setFilteredProducts(allProducts.filter((p) =>
        p.name.toLowerCase().includes(query) ||
        (p.description && p.description.toLowerCase().includes(query))
      ));
    }
  }, [searchQuery, categories, allProducts]);

  const onRefresh = () => { setRefreshing(true); loadData(); };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return '¡Buenos días';
    if (hour < 18) return '¡Buenas tardes';
    return '¡Buenas noches';
  };

  const getUserInitials = (): string => {
    const name = customer?.name ?? 'Cliente';
    const parts = name.trim().split(' ');
    return parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : parts[0].substring(0, 2).toUpperCase();
  };

  const getCartQuantity = (productId: string): number =>
    cartItems.find((item) => item.product.id === productId)?.quantity ?? 0;

  const renderProductResult = (product: Product) => {
    const cartQty = getCartQuantity(product.id);
    return (
      <TouchableOpacity
        key={product.id}
        style={styles.productResult}
        onPress={() => navigation.navigate('Products', {
          categoryId: product.categoryId,
          categoryName: product.category ?? 'Productos',
        })}
        activeOpacity={0.75}
      >
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.productImage} />
        ) : (
          <View style={[styles.productImage, styles.productPlaceholder]}>
            <Ionicons name="restaurant-outline" size={22} color={COLORS.textLight} />
          </View>
        )}
        <View style={styles.productInfo}>
          <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
          {product.description ? (
            <Text style={styles.productDescription} numberOfLines={1}>{product.description}</Text>
          ) : null}
          <Text style={styles.productPrice}>${product.price.toFixed(2)}</Text>
        </View>
        <TouchableOpacity
          style={[styles.addButton, cartQty > 0 && styles.addButtonActive]}
          onPress={() => addItem(product)}
        >
          {cartQty > 0 ? (
            <Text style={styles.qtyBadgeText}>{cartQty}</Text>
          ) : (
            <Ionicons name="add" size={20} color={COLORS.background} />
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      {/* Blobs decorativos */}
      <View style={styles.blobTopRight} pointerEvents="none" />
      <View style={styles.blobMidLeft} pointerEvents="none" />

      {/* Header row */}
      <Animated.View
        style={[styles.headerTop, { opacity: fadeAnim, transform: [{ translateY: headerSlideY }] }]}
      >
        <View style={styles.headerLeft}>
          <Text style={styles.greeting}>{getGreeting()},</Text>
          <Text style={styles.userName}>
            {customer?.name?.split(' ')[0] ?? 'Cliente'}!
          </Text>
        </View>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarInitials}>{getUserInitials()}</Text>
        </View>
      </Animated.View>

      {/* Buscador */}
      <Animated.View style={{ opacity: fadeAnim }}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="¿Qué se te antoja hoy?"
        />
      </Animated.View>

      {/* Banner promocional */}
      <Animated.View
        style={[styles.bannerContainer, { opacity: fadeAnim, transform: [{ scale: bannerScale }] }]}
      >
        <LinearGradient
          colors={[COLORS.gradientStart, COLORS.gradientEnd, '#B45309']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.banner}
        >
          <View style={styles.bannerHighlight} />
          <View style={styles.bannerContent}>
            <View style={styles.bannerBadge}>
              <Text style={styles.bannerBadgeText}>OFERTA DEL DÍA</Text>
            </View>
            <Text style={styles.bannerTitle}>¡Promoción especial!</Text>
            <Text style={styles.bannerSubtitle}>20% de descuento en tu primer pedido</Text>
            <TouchableOpacity style={styles.bannerButton} activeOpacity={0.85}>
              <Text style={styles.bannerButtonText}>Pedir ahora</Text>
              <Ionicons name="arrow-forward" size={13} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
          <View style={styles.bannerIconCircle}>
            <Ionicons name="restaurant" size={36} color={`${COLORS.background}CC`} />
          </View>
        </LinearGradient>
      </Animated.View>

      {/* Resultados de búsqueda */}
      {filteredProducts.length > 0 && (
        <Animated.View style={[styles.searchResultsSection, { opacity: fadeAnim }]}>
          <Text style={styles.sectionTitle}>
            {filteredProducts.length} resultado{filteredProducts.length !== 1 ? 's' : ''} encontrado{filteredProducts.length !== 1 ? 's' : ''}
          </Text>
          {filteredProducts.map(renderProductResult)}
        </Animated.View>
      )}

      <Animated.View style={{ opacity: fadeAnim }}>
        <Text style={styles.sectionTitle}>Categorías</Text>
      </Animated.View>
    </View>
  );

  const renderCategory = ({ item, index }: { item: Category; index: number }) => {
    const i = Math.min(index, 19);
    return (
      <Animated.View
        style={[
          styles.categoryWrapper,
          index % 2 === 0 ? styles.leftCard : styles.rightCard,
          { opacity: catOpacity[i], transform: [{ translateY: catSlideY[i] }] },
        ]}
      >
        <CategoryCard
          category={item}
          onPress={() => navigation.navigate('Products', { categoryId: item.id, categoryName: item.name })}
        />
      </Animated.View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <LinearGradient
          colors={[`${COLORS.primary}20`, `${COLORS.primary}05`]}
          style={styles.loadingIconBg}
        >
          <Ionicons name="restaurant" size={40} color={COLORS.primary} />
        </LinearGradient>
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: SPACING.xl }} />
        <Text style={styles.loadingText}>Preparando tu menú...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />

      <FlatList
        data={filteredCategories}
        renderItem={renderCategory}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={renderHeader}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={
          <Animated.View style={[styles.emptyContainer, { opacity: fadeAnim }]}>
            <View style={styles.emptyIconWrapper}>
              <Ionicons name="restaurant-outline" size={52} color={COLORS.textLight} />
            </View>
            <Text style={styles.emptyTitle}>
              {searchQuery ? 'Sin coincidencias' : 'Menú no disponible'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery
                ? 'Prueba con otra búsqueda'
                : 'El menú estará disponible pronto. ¡Vuelve en un momento!'}
            </Text>
          </Animated.View>
        }
        showsVerticalScrollIndicator={false}
      />

      <FloatingCartButton
        onPress={() => navigation.navigate('MainTabs', { screen: 'Cart' } as never)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  // ── Loading ──────────────────────────────────────────────────────
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingIconBg: {
    width: 100,
    height: 100,
    borderRadius: BORDER_RADIUS.xxl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: SPACING.md,
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    fontWeight: FONT_WEIGHT.medium,
  },

  // ── Header ───────────────────────────────────────────────────────
  header: {
    paddingTop: SPACING.md,
    overflow: 'hidden',
  },
  blobTopRight: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 200,
    height: 200,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    opacity: 0.06,
  },
  blobMidLeft: {
    position: 'absolute',
    top: 140,
    left: -70,
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    opacity: 0.04,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  headerLeft: { flex: 1 },
  greeting: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    fontWeight: FONT_WEIGHT.medium,
    marginBottom: 2,
  },
  userName: {
    fontSize: FONT_SIZE.xxxl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    letterSpacing: -0.5,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  avatarInitials: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },

  // ── Banner ───────────────────────────────────────────────────────
  bannerContainer: {
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  banner: {
    borderRadius: BORDER_RADIUS.xxl,
    padding: SPACING.xl,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 7,
  },
  bannerHighlight: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    height: '50%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
  },
  bannerContent: { flex: 1 },
  bannerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: BORDER_RADIUS.sm,
    marginBottom: SPACING.sm,
  },
  bannerBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
    letterSpacing: 1,
  },
  bannerTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
    marginBottom: SPACING.xs,
  },
  bannerSubtitle: {
    fontSize: FONT_SIZE.sm,
    color: `${COLORS.background}CC`,
    marginBottom: SPACING.md,
    fontWeight: FONT_WEIGHT.medium,
    lineHeight: 18,
  },
  bannerButton: {
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  bannerButtonText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.primary,
  },
  bannerIconCircle: {
    width: 72,
    height: 72,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: `${COLORS.background}25`,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: SPACING.lg,
    borderWidth: 1.5,
    borderColor: `${COLORS.background}20`,
  },

  // ── Títulos de sección ───────────────────────────────────────────
  sectionTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
  },

  // ── Resultados de búsqueda ───────────────────────────────────────
  searchResultsSection: {
    marginBottom: SPACING.xl,
  },
  productResult: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  productImage: {
    width: 56,
    height: 56,
    borderRadius: BORDER_RADIUS.md,
  },
  productPlaceholder: {
    backgroundColor: COLORS.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  productInfo: { flex: 1, marginLeft: SPACING.md },
  productName: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  productDescription: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  productPrice: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.primary,
    marginTop: 4,
  },
  addButton: {
    width: 38,
    height: 38,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 4,
  },
  addButtonActive: {
    backgroundColor: COLORS.primaryDark,
  },
  qtyBadgeText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },

  // ── Grid de categorías ───────────────────────────────────────────
  listContent: { paddingBottom: 180 },
  categoryWrapper: { flex: 1 },
  leftCard: { paddingLeft: SPACING.lg, paddingRight: SPACING.sm },
  rightCard: { paddingLeft: SPACING.sm, paddingRight: SPACING.lg },

  // ── Empty state ──────────────────────────────────────────────────
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: SPACING.xxxl,
  },
  emptyIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
