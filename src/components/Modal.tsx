import React from 'react';
import { Modal as RNModal, ModalProps, Platform, View } from 'react-native';
import { takeTouch } from '../navigation/swipe';

/**
 * Okno přes obrazovku. V telefonu dotyky z okna probublávají i do obrazovky
 * pod ním, proto je označíme — jinak by přejetí v okně posunulo obrazovku za ním.
 */
export function Modal({ children, ...rest }: ModalProps) {
  return (
    <RNModal {...rest}>
      {Platform.OS === 'web' ? children : <View style={{ flex: 1 }} onTouchStart={takeTouch}>{children}</View>}
    </RNModal>
  );
}
