import React from 'react';
import { Text, TouchableOpacity } from 'react-native';

interface FilterChipProps {
    label: string;
    active: boolean;
    onPress: () => void;
}

export const FilterChip = ({ label, active, onPress }: FilterChipProps) => (
  <TouchableOpacity 
      onPress={onPress} 
      className={`px-4 py-2 rounded-full mr-2 border ${
          active 
            ? 'bg-blue-50 border-blue-600' 
            : 'bg-slate-100 border-slate-100'
      }`}
  >
      <Text className={`text-xs font-bold ${
          active ? 'text-blue-600' : 'text-slate-500'
      }`}>
          {label}
      </Text>
  </TouchableOpacity>
);