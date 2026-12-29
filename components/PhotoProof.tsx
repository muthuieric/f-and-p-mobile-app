import { CameraView, useCameraPermissions } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useRef, useState } from "react";
import { Image, Linking, ScrollView, Text, TextInput, View } from "react-native";
import Button from "@/components/ui/Button";

const WIDTH = 1000; // readable, and small enough to send on a weak connection

/** A photo and a name, for packages left with a guard, neighbour or reception. */
export function PhotoProof({ photo, receivedBy, busy, onPhoto, onReceivedBy }: { photo: string | null; receivedBy: string; busy: boolean; onPhoto: (dataUrl: string | null) => void; onReceivedBy: (name: string) => void }) {
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [taking, setTaking] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const take = async () => {
    setTaking(true);
    setFailed(false);
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (!picture) throw new Error("no picture");
      // Making a smaller copy also removes the hidden location that phones add
      const small = await (await ImageManipulator.manipulate(picture.uri).resize({ width: WIDTH }).renderAsync()).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      if (!small.base64) throw new Error("no data");
      onPhoto(`data:image/jpeg;base64,${small.base64.replace(/^data:[^,]*,/, "")}`);
    } catch {
      setFailed(true);
    } finally {
      setTaking(false);
    }
  };

  if (!permission) return <View className="flex-1" />;
  if (!permission.granted) {
    return (
      <View className="flex-1 justify-center gap-3 px-4">
        <Text className="text-center text-base text-stone-800">Allow the camera to photograph the package.</Text>
        <Button title={permission.canAskAgain ? "Allow camera" : "Open phone settings"} onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())} />
      </View>
    );
  }
  return (
    <ScrollView className="flex-1 px-4" keyboardShouldPersistTaps="handled">
      <Text className="mb-2 text-base text-stone-800">Photograph the package where you left it, or with the person who took it.</Text>
      <View className="mb-3 h-72 overflow-hidden rounded-2xl bg-ink">
        {photo ? (
          <Image accessibilityLabel="Your photo of the package" source={{ uri: photo }} className="h-full w-full" resizeMode="contain" />
        ) : (
          <CameraView ref={camera} style={{ flex: 1 }} onCameraReady={() => setReady(true)} />
        )}
      </View>
      {failed && <Text accessibilityRole="alert" className="mb-3 text-base font-semibold text-red-800">The photo didn&apos;t work. Try again.</Text>}
      <Button
        title={photo ? "Take another photo" : "Take photo"}
        variant="outline"
        loading={taking}
        disabled={busy || (!photo && !ready)}
        onPress={() => {
          if (!photo) return void take();
          setReady(false);
          onPhoto(null);
        }}
      />
      <Text className="mb-1 mt-4 text-sm font-semibold text-stone-800">Who took the package?</Text>
      <TextInput accessibilityLabel="Who took the package?" value={receivedBy} onChangeText={onReceivedBy} placeholder="For example: Guard, Gate B" placeholderTextColor="#57514b" maxLength={120} editable={!busy} className="mb-4 h-12 rounded-xl border border-stone-400 px-4 text-base text-ink" />
    </ScrollView>
  );
}
