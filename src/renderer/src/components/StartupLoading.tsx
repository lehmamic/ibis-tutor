import { useState } from 'react';

import { AppIcon } from './Pictures.tsx';
import { Mark, Screen } from './StartupLoading.styled.tsx';

const APPEAR_AFTER_MS = 400;

export function StartupLoading() {
  const [delayMs] = useState(() => APPEAR_AFTER_MS - performance.now());
  return (
    <Screen aria-busy="true">
      <Mark role="status" $delayMs={delayMs}>
        <AppIcon size={56} />
        <span>Ibis Tutor startet …</span>
      </Mark>
    </Screen>
  );
}
