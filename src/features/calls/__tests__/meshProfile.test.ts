import { meshVideoProfile } from '../useCallEngine';

describe('meshVideoProfile', () => {
  it('scales video down as group size grows', () => {
    expect(meshVideoProfile(1).width).toBe(1280);
    expect(meshVideoProfile(3).width).toBe(640);
    expect(meshVideoProfile(5).width).toBe(480);
    expect(meshVideoProfile(7).width).toBe(320);
    expect(meshVideoProfile(7).maxBitrate).toBeLessThan(meshVideoProfile(1).maxBitrate);
  });
});
