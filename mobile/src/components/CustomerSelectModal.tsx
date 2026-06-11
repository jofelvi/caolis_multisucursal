import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, FONT_SIZE, FONT_WEIGHT, BORDER_RADIUS } from '../constants';
import { customerService } from '../services';
import { Customer } from '../types';

type Tab = 'search' | 'member' | 'register';

export interface SelectedCustomer {
  id: string;
  name: string;
  associateNumber?: string | null;
  phone?: string | null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (customer: SelectedCustomer | null) => void;
}

export const CustomerSelectModal: React.FC<Props> = ({ visible, onClose, onSelect }) => {
  const [tab, setTab] = useState<Tab>('search');

  // Search tab
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);

  // Member tab
  const [memberAction, setMemberAction] = useState('');
  const [memberLoading, setMemberLoading] = useState(false);

  // Register tab
  const [regName, setRegName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regCedula, setRegCedula] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [registering, setRegistering] = useState(false);

  const reset = () => {
    setTab('search');
    setSearchQuery('');
    setSearchResults([]);
    setMemberAction('');
    setRegName('');
    setRegLastName('');
    setRegCedula('');
    setRegPhone('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const skipAndClose = () => {
    reset();
    onSelect(null);
  };

  const pickCustomer = (c: Customer) => {
    reset();
    onSelect({
      id: c.id,
      name: c.name,
      associateNumber: c.associateNumber ?? c.memberNumber ?? null,
      phone: c.phone,
    });
  };

  const doSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      Alert.alert('Busqueda muy corta', 'Escribe al menos 2 caracteres');
      return;
    }
    setSearching(true);
    try {
      // Si es puro digito, busca con padding tambien para matchear memberAction "00590"
      const queries =
        /^\d+$/.test(q) && q.length < 5
          ? [q, q.padStart(5, '0')]
          : [q];
      const all = await Promise.all(queries.map((t) => customerService.search(t)));
      const merged = Array.from(
        new Map(all.flat().map((c) => [c.id, c])).values(),
      );
      setSearchResults(merged);
      if (merged.length === 0) {
        Alert.alert(
          'Sin resultados',
          'No se encontraron clientes con esa busqueda. Si es un numero de accion, prueba en la pestana "Socio".',
        );
      }
    } catch {
      Alert.alert('Error', 'No se pudo realizar la busqueda');
    } finally {
      setSearching(false);
    }
  };

  const doMemberSearch = async () => {
    const action = memberAction.trim();
    if (!action || !/^\d+$/.test(action)) {
      Alert.alert('Numero invalido', 'Ingresa solo digitos del numero de socio');
      return;
    }
    setMemberLoading(true);
    try {
      // Consulta directa a Firestore via /api/members. Acepta "590" o "00590".
      const member = await customerService.lookupMember(action);
      reset();
      onSelect({
        id: `member-${member.accion}`,
        name: member.nombre,
        associateNumber: member.accion, // ya viene padded a 5 digitos
        phone: null,
      });
    } catch {
      Alert.alert(
        'Socio no encontrado',
        `No existe un socio con el numero ${action.padStart(5, '0')}.`,
      );
    } finally {
      setMemberLoading(false);
    }
  };

  const doRegister = async () => {
    const name = regName.trim();
    if (!name) {
      Alert.alert('Nombre requerido', 'El nombre es obligatorio');
      return;
    }
    setRegistering(true);
    try {
      const fullName = regLastName.trim() ? `${name} ${regLastName.trim()}` : name;
      const created = await customerService.create({
        name: fullName,
        cedula: regCedula.trim() || undefined,
        phone: regPhone.trim() || undefined,
      });
      pickCustomer(created);
    } catch {
      Alert.alert('Error', 'No se pudo registrar el cliente');
    } finally {
      setRegistering(false);
    }
  };

  const renderTab = (key: Tab, label: string, icon: keyof typeof Ionicons.glyphMap) => (
    <TouchableOpacity
      style={[styles.tab, tab === key && styles.tabActive]}
      onPress={() => setTab(key)}
      key={key}
    >
      <Ionicons name={icon} size={18} color={tab === key ? COLORS.primary : COLORS.textSecondary} />
      <Text style={[styles.tabLabel, tab === key && styles.tabLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Cliente del pedido</Text>
            <TouchableOpacity onPress={close}>
              <Ionicons name="close" size={26} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>Opcional. Puedes continuar sin asignar cliente.</Text>

          <View style={styles.tabs}>
            {renderTab('search', 'Buscar', 'search-outline')}
            {renderTab('member', 'Socio', 'card-outline')}
            {renderTab('register', 'Nuevo', 'person-add-outline')}
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {tab === 'search' && (
              <View>
                <Text style={styles.label}>Nombre, telefono o email</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Ej: Juan, 04141234567"
                    placeholderTextColor={COLORS.textSecondary}
                    onSubmitEditing={doSearch}
                  />
                  <TouchableOpacity style={styles.iconBtn} onPress={doSearch} disabled={searching}>
                    {searching ? (
                      <ActivityIndicator color={COLORS.primary} />
                    ) : (
                      <Ionicons name="search" size={22} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                </View>

                {searchResults.map((c) => (
                  <TouchableOpacity key={c.id} style={styles.resultRow} onPress={() => pickCustomer(c)}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName}>{c.name}</Text>
                      <Text style={styles.resultMeta}>
                        {c.phone ? `${c.phone} · ` : ''}
                        {c.associateNumber ? `Socio #${c.associateNumber}` : ''}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {tab === 'member' && (
              <View>
                <Text style={styles.label}>Numero de socio (accion)</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    value={memberAction}
                    onChangeText={setMemberAction}
                    placeholder="Ej: 1234"
                    placeholderTextColor={COLORS.textSecondary}
                    keyboardType="number-pad"
                    onSubmitEditing={doMemberSearch}
                  />
                  <TouchableOpacity style={styles.iconBtn} onPress={doMemberSearch} disabled={memberLoading}>
                    {memberLoading ? (
                      <ActivityIndicator color={COLORS.primary} />
                    ) : (
                      <Ionicons name="search" size={22} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                </View>
                <Text style={styles.hint}>
                  Si el socio no esta registrado en clientes aun, registralo en la pestana "Nuevo".
                </Text>
              </View>
            )}

            {tab === 'register' && (
              <View>
                <Text style={styles.label}>Nombre *</Text>
                <TextInput
                  style={styles.inputFull}
                  value={regName}
                  onChangeText={setRegName}
                  placeholder="Juan"
                  placeholderTextColor={COLORS.textSecondary}
                />

                <Text style={styles.label}>Apellido</Text>
                <TextInput
                  style={styles.inputFull}
                  value={regLastName}
                  onChangeText={setRegLastName}
                  placeholder="Perez"
                  placeholderTextColor={COLORS.textSecondary}
                />

                <Text style={styles.label}>Cedula</Text>
                <TextInput
                  style={styles.inputFull}
                  value={regCedula}
                  onChangeText={setRegCedula}
                  placeholder="V-12345678"
                  placeholderTextColor={COLORS.textSecondary}
                />

                <Text style={styles.label}>Telefono</Text>
                <TextInput
                  style={styles.inputFull}
                  value={regPhone}
                  onChangeText={setRegPhone}
                  placeholder="04141234567"
                  placeholderTextColor={COLORS.textSecondary}
                  keyboardType="phone-pad"
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, registering && { opacity: 0.6 }]}
                  onPress={doRegister}
                  disabled={registering}
                >
                  {registering ? (
                    <ActivityIndicator color="#000" />
                  ) : (
                    <>
                      <Ionicons name="person-add" size={18} color="#000" />
                      <Text style={styles.primaryBtnText}>Registrar y continuar</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.skipBtn} onPress={skipAndClose}>
            <Text style={styles.skipBtnText}>Continuar sin cliente</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: BORDER_RADIUS.lg,
    borderTopRightRadius: BORDER_RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: FONT_SIZE.xl,
    fontWeight: FONT_WEIGHT.bold,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
    gap: 6,
    borderRadius: BORDER_RADIUS.sm,
  },
  tabActive: {
    backgroundColor: COLORS.background,
  },
  tabLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    fontWeight: FONT_WEIGHT.medium,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: FONT_WEIGHT.bold,
  },
  body: {
    maxHeight: 380,
  },
  label: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
    marginBottom: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
  },
  inputFull: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
    marginBottom: SPACING.xs,
  },
  iconBtn: {
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
  },
  hint: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
    fontStyle: 'italic',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    marginTop: SPACING.sm,
  },
  resultName: {
    fontSize: FONT_SIZE.md,
    color: COLORS.text,
    fontWeight: FONT_WEIGHT.bold,
  },
  resultMeta: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    marginTop: SPACING.lg,
  },
  primaryBtnText: {
    color: '#000',
    fontSize: FONT_SIZE.md,
    fontWeight: FONT_WEIGHT.bold,
  },
  skipBtn: {
    paddingVertical: SPACING.sm,
    marginTop: SPACING.md,
    alignItems: 'center',
  },
  skipBtnText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    textDecorationLine: 'underline',
  },
});
