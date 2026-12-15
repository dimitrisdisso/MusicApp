import React from 'react';
import { View, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { AppProvider, useApp } from '@/state/app';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

function Gate() {
  const { ready } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><Txt v="label">Opening your practice room…</Txt></View>;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'fade' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="exercise/[id]" options={{ gestureEnabled: false }} />
      <Stack.Screen name="assessment/[id]" options={{ gestureEnabled: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, JetBrainsMono_400Regular, JetBrainsMono_500Medium });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? '#050506' : C.bg, alignItems: 'center' }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 520, backgroundColor: C.bg }}>
          <StatusBar style="light" />
          <AppProvider><Gate /></AppProvider>
        </View>
      </View>
    </SafeAreaProvider>
  );
}
