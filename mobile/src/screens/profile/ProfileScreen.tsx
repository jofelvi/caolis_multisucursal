import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../store';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, BORDER_RADIUS, SHADOWS } from '../../constants';

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  color?: string;
  showChevron?: boolean;
}

export const ProfileScreen: React.FC = () => {
  const { customer, user, signOut, updateProfile, isLoading } = useAuthStore();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(customer?.name ?? '');
  const [editPhone, setEditPhone] = useState(customer?.phone ?? '');
  const [editAddress, setEditAddress] = useState(customer?.address ?? '');
  const [editMemberNumber, setEditMemberNumber] = useState(customer?.memberNumber ?? '');
  const [isSaving, setIsSaving] = useState(false);

  const avatarInitial = customer?.name?.charAt(0).toUpperCase() ?? 'U';

  const handleSignOut = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Estás seguro de que deseas cerrar sesión?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', style: 'destructive', onPress: signOut },
      ]
    );
  };

  const handleStartEdit = () => {
    setEditName(customer?.name ?? '');
    setEditPhone(customer?.phone ?? '');
    setEditAddress(customer?.address ?? '');
    setEditMemberNumber(customer?.memberNumber ?? '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Error', 'El nombre es requerido');
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile({
        name: editName.trim(),
        phone: editPhone.trim() || null,
        address: editAddress.trim() || null,
        memberNumber: editMemberNumber.trim() || null,
      });
      setIsEditing(false);
      Alert.alert('¡Perfil actualizado!', 'Tu información ha sido guardada correctamente');
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el perfil');
    } finally {
      setIsSaving(false);
    }
  };

  const personalInfo: MenuItem[] = [
    {
      icon: 'person-outline',
      label: 'Nombre',
      value: customer?.name ?? '-',
    },
    {
      icon: 'mail-outline',
      label: 'Email',
      value: customer?.email ?? user?.email ?? '-',
    },
    {
      icon: 'call-outline',
      label: 'Teléfono',
      value: customer?.phone ?? '-',
    },
    {
      icon: 'location-outline',
      label: 'Dirección',
      value: customer?.address ?? '-',
    },
    {
      icon: 'card-outline',
      label: 'Número de socio',
      value: customer?.memberNumber ?? '-',
    },
  ];

  const appInfo: MenuItem[] = [
    {
      icon: 'help-circle-outline',
      label: 'Centro de ayuda',
      showChevron: true,
    },
    {
      icon: 'document-text-outline',
      label: 'Términos y condiciones',
      showChevron: true,
    },
    {
      icon: 'shield-checkmark-outline',
      label: 'Política de privacidad',
      showChevron: true,
    },
    {
      icon: 'information-circle-outline',
      label: 'Versión',
      value: '1.0.0',
    },
  ];

  const renderMenuItem = (item: MenuItem, index: number, isLast: boolean) => (
    <TouchableOpacity
      key={index}
      style={[styles.menuItem, !isLast && styles.menuItemBorder]}
      onPress={item.onPress}
      disabled={!item.onPress && !item.showChevron}
      activeOpacity={item.onPress || item.showChevron ? 0.7 : 1}
    >
      <View style={[styles.menuIconContainer, { backgroundColor: `${item.color ?? COLORS.primary}15` }]}>
        <Ionicons name={item.icon} size={18} color={item.color ?? COLORS.primary} />
      </View>
      <View style={styles.menuContent}>
        <Text style={styles.menuLabel}>{item.label}</Text>
        {item.value && (
          <Text style={styles.menuValue} numberOfLines={1}>
            {item.value}
          </Text>
        )}
      </View>
      {item.showChevron && (
        <Ionicons name="chevron-forward" size={18} color={COLORS.textLight} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar Header */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {/* Glow detrás del avatar */}
            <View style={styles.avatarGlow} />
            <LinearGradient
              colors={[COLORS.gradientStart, COLORS.gradientEnd]}
              style={styles.avatar}
            >
              <Text style={styles.avatarText}>{avatarInitial}</Text>
            </LinearGradient>
            <TouchableOpacity style={styles.editAvatarButton}>
              <Ionicons name="camera" size={13} color={COLORS.background} />
            </TouchableOpacity>
          </View>
          <Text style={styles.name}>{customer?.name ?? 'Usuario'}</Text>
          <Text style={styles.email}>{user?.email ?? ''}</Text>
          {customer?.memberNumber && (
            <View style={styles.memberBadge}>
              <Ionicons name="card-outline" size={13} color={COLORS.primary} />
              <Text style={styles.memberText}>Socio #{customer.memberNumber}</Text>
            </View>
          )}
        </View>

        {/* Info Personal */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <Ionicons name="person-circle-outline" size={20} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Información Personal</Text>
            </View>
            {!isEditing && (
              <TouchableOpacity onPress={handleStartEdit} style={styles.editButton}>
                <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                <Text style={styles.editButtonText}>Editar</Text>
              </TouchableOpacity>
            )}
          </View>

          {isEditing ? (
            <View style={styles.sectionCard}>
              <View style={styles.editField}>
                <Text style={styles.editLabel}>Nombre</Text>
                <TextInput
                  style={styles.editInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Tu nombre completo"
                  placeholderTextColor={COLORS.textLight}
                />
              </View>
              <View style={styles.editFieldDivider} />
              <View style={styles.editField}>
                <Text style={styles.editLabel}>Email</Text>
                <Text style={styles.editReadonly}>{customer?.email ?? user?.email ?? '-'}</Text>
              </View>
              <View style={styles.editFieldDivider} />
              <View style={styles.editField}>
                <Text style={styles.editLabel}>Teléfono</Text>
                <TextInput
                  style={styles.editInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="Tu número de teléfono"
                  placeholderTextColor={COLORS.textLight}
                  keyboardType="phone-pad"
                />
              </View>
              <View style={styles.editFieldDivider} />
              <View style={styles.editField}>
                <Text style={styles.editLabel}>Dirección</Text>
                <TextInput
                  style={styles.editInput}
                  value={editAddress}
                  onChangeText={setEditAddress}
                  placeholder="Tu dirección"
                  placeholderTextColor={COLORS.textLight}
                />
              </View>
              <View style={styles.editFieldDivider} />
              <View style={styles.editField}>
                <Text style={styles.editLabel}>Número de socio</Text>
                <TextInput
                  style={styles.editInput}
                  value={editMemberNumber}
                  onChangeText={setEditMemberNumber}
                  placeholder="Tu número de socio del club"
                  placeholderTextColor={COLORS.textLight}
                />
              </View>
              <View style={styles.editActions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleCancelEdit}
                  disabled={isSaving}
                >
                  <Text style={styles.cancelButtonText}>Cancelar</Text>
                </TouchableOpacity>
                <View style={[styles.saveButtonWrapper, isSaving && styles.saveButtonWrapperDisabled]}>
                  <TouchableOpacity
                    onPress={handleSaveProfile}
                    disabled={isSaving}
                    activeOpacity={0.9}
                  >
                    <LinearGradient
                      colors={[COLORS.gradientStart, COLORS.gradientEnd]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.saveButton}
                    >
                      {isSaving ? (
                        <ActivityIndicator color={COLORS.background} size="small" />
                      ) : (
                        <Text style={styles.saveButtonText}>Guardar</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.sectionCard}>
              {personalInfo.map((item, index) =>
                renderMenuItem(item, index, index === personalInfo.length - 1)
              )}
            </View>
          )}
        </View>

        {/* Info de la App */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <Ionicons name="apps-outline" size={20} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Acerca de la App</Text>
            </View>
          </View>
          <View style={styles.sectionCard}>
            {appInfo.map((item, index) =>
              renderMenuItem(item, index, index === appInfo.length - 1)
            )}
          </View>
        </View>

        {/* Cerrar sesión */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.error} />
          <Text style={styles.signOutText}>Cerrar Sesión</Text>
        </TouchableOpacity>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Arena Restobar</Text>
          <Text style={styles.footerSubtext}>Hecho con ❤ para ti</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSecondary,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  header: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: SPACING.lg,
  },
  avatarGlow: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.primary,
    opacity: 0.2,
    top: -10,
    left: -10,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  avatarText: {
    fontSize: 40,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.background,
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.backgroundSecondary,
  },
  name: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  email: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
  },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: `${COLORS.primary}15`,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: `${COLORS.primary}25`,
  },
  memberText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.semibold,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.text,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: `${COLORS.primary}12`,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.full,
  },
  editButtonText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.medium,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.small,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuIconContainer: {
    width: 38,
    height: 38,
    borderRadius: BORDER_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  menuContent: {
    flex: 1,
  },
  menuLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  menuValue: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.medium,
  },
  // Modo edición
  editField: {
    padding: SPACING.lg,
  },
  editFieldDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginHorizontal: SPACING.lg,
  },
  editLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: FONT_WEIGHT.semibold,
  },
  editInput: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.medium,
    borderBottomWidth: 1,
    borderBottomColor: `${COLORS.primary}40`,
    paddingVertical: SPACING.xs,
  },
  editReadonly: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textLight,
    fontWeight: FONT_WEIGHT.medium,
    paddingVertical: SPACING.xs,
  },
  editActions: {
    flexDirection: 'row',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    fontWeight: FONT_WEIGHT.medium,
  },
  saveButtonWrapper: {
    flex: 1,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    borderRadius: BORDER_RADIUS.md,
  },
  saveButtonWrapperDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  saveButton: {
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.background,
    fontWeight: FONT_WEIGHT.semibold,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${COLORS.error}12`,
    borderRadius: BORDER_RADIUS.xl,
    paddingVertical: SPACING.lg,
    gap: SPACING.sm,
    marginTop: SPACING.md,
    borderWidth: 1,
    borderColor: `${COLORS.error}20`,
  },
  signOutText: {
    color: COLORS.error,
    fontSize: FONT_SIZE.lg,
    fontWeight: FONT_WEIGHT.semibold,
  },
  footer: {
    alignItems: 'center',
    marginTop: SPACING.xxl,
    paddingTop: SPACING.lg,
  },
  footerText: {
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.semibold,
    color: COLORS.textSecondary,
  },
  footerSubtext: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textLight,
    marginTop: SPACING.xs,
  },
});
