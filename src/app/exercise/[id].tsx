import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { getExercise } from '@/exercises/library';
import { ExerciseFlow } from '@/runners/ExerciseFlow';
import { C, S } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

export default function ExerciseScreen() {
  const { id, src } = useLocalSearchParams<{ id: string; src?: string }>();
  const ex = getExercise(String(id));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flex: 1, paddingHorizontal: S.pad, paddingBottom: 8 }}>
        {ex ? <ExerciseFlow key={ex.id} ex={ex} source={src === 'plan' ? 'plan' : 'free'} /> : <Txt v="title">Exercise not found</Txt>}
      </View>
    </SafeAreaView>
  );
}
