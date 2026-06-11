import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { COLORS } from '../../constants/theme';
import { RootStackParamList } from '../../navigation/types';
import { StationOrdersScreen } from './StationOrdersScreen';

type KitchenScreenProps = NativeStackScreenProps<RootStackParamList, 'Kitchen'>;

export const KitchenScreen: React.FC<KitchenScreenProps> = ({ navigation }) => {
  return (
    <View style={s.container}>
      <StationOrdersScreen station="KITCHEN" />
      <TouchableOpacity
        style={s.inventoryButton}
        onPress={() => navigation.navigate('KitchenInventory')}
      >
        <Ionicons name="cube" size={24} color="#fff" />
      </TouchableOpacity>
    </View>
  );
};

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  inventoryButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
});
