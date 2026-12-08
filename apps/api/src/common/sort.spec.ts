import { naturalCompare } from './sort';

describe('naturalCompare', () => {
  it('xếp số > chữ cái > chữ Hán (theo pinyin)', () => {
    const names = ['游戏-200w', 'click-10', '11-02-01', 'click-2', 'Banana', '11-01-01', '阿里', 'click-1', '中国', 'apple', '百度', '2-a', '11-01-03'];
    expect(names.sort(naturalCompare)).toEqual([
      '2-a',
      '11-01-01',
      '11-01-03',
      '11-02-01',
      'apple',
      'Banana',
      'click-1',
      'click-2',
      'click-10',
      '阿里',
      '百度',
      '游戏-200w',
      '中国',
    ]);
  });
});
