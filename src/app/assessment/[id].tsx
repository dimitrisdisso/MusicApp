import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { AssessmentFlow } from '@/runners/AssessmentFlow';
import { C, S } from '@/ui/theme';
import { DISCIPLINES, Discipline } from '@/exercises/types';

export default function AssessmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = (DISCIPLINES.includes(id as Discipline) ? id : 'theory') as Discipline;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flex: 1, paddingHorizontal: S.pad, paddingBottom: 8 }}><AssessmentFlow discipline={d} /></View>
    </SafeAreaView>
  );
}
