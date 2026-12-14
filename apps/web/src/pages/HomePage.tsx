import { useState } from 'react';
import { Card, DatePicker, Empty, Switch, Table, Tag, App } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import PageHead from '../components/PageHead';
import UrlCell from '../components/UrlCell';
import { getDashboard, updateLinkAd } from '../api/endpoints';
import { fmt, useIsMobile } from '../hooks';
import { useReadOnly } from '../auth';
import { naturalCompare } from '../utils/sort';
import type { DashboardLink } from '../types';

type DashboardAd = DashboardLink['ads'][number];

export default function HomePage() {
  const [date, setDate] = useState<Dayjs>(dayjs());
  const dateStr = date.format('YYYY-MM-DD');
  const isToday = dateStr === dayjs().format('YYYY-MM-DD');
  const qc = useQueryClient();
  const { message } = App.useApp();
  const readOnly = useReadOnly();
  const isMobile = useIsMobile();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', dateStr],
    queryFn: () => getDashboard(dateStr),
    refetchInterval: isToday ? 5000 : false,
  });

  const toggle = useMutation({
    mutationFn: (v: { linkId: string; adId: string; status: boolean }) =>
      updateLinkAd(v.linkId, v.adId, { status: v.status }),
    onSuccess: () => {
      message.success('状态已更新');
      qc.invalidateQueries(); // đồng bộ mọi trang cho cùng một quảng cáo
    },
    onError: () => message.error('更新失败'),
  });

  const statusSwitch = (link: DashboardLink, r: DashboardAd) => (
    <Switch
      size="small"
      checked={r.status}
      loading={toggle.isPending}
      disabled={readOnly}
      onChange={(checked) => toggle.mutate({ linkId: link.id, adId: r.adId, status: checked })}
    />
  );

  const columns = (link: DashboardLink) => [
    { title: '序列', dataIndex: 'seq', width: 60, align: 'center' as const },
    { title: '名称', dataIndex: 'name', width: 180, render: (v: string) => <b className="name-cell">{v}</b> },
    { title: '链接', dataIndex: 'targetUrl', render: (v: string) => <UrlCell url={v} /> },
    { title: '权重', dataIndex: 'weight', align: 'right' as const, width: 80 },
    { title: '限流', dataIndex: 'dailyLimit', align: 'right' as const, width: 100, render: fmt },
    { title: '日流', dataIndex: 'today', align: 'right' as const, width: 100, render: (v: number) => <b>{fmt(v)}</b> },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      align: 'center' as const,
      render: (_: boolean, r: DashboardAd) => statusSwitch(link, r),
    },
    { title: '备注', dataIndex: 'note' },
  ];

  const kpis = (link: DashboardLink) => (
    <div className="home-kpis">
      <span className="kpi">
        昨日总量 <b>{link.ads.length ? fmt(link.yesterdayTotal) : '—'}</b>
      </span>
      <span className="kpi">
        {isToday && <span className="live-dot" />}
        {isToday ? '今日实时' : '当日总量'}{' '}
        <b style={{ color: '#2fb3c4' }}>{link.ads.length ? fmt(link.todayTotal) : '—'}</b>
      </span>
    </div>
  );

  /**
   * Điện thoại: mỗi quảng cáo là một khối xếp dọc (tên + công tắc, link, số liệu, ghi chú)
   * thay cho bảng rộng cuộn ngang bên trong thẻ — chỉ còn vuốt dọc cả trang.
   */
  const mobileList = (link: DashboardLink) => (
    <div className="home-ad-list">
      {link.ads.map((r) => (
        <div key={r.linkAdId} className="home-ad">
          <div className="home-ad-top">
            <span className="home-ad-seq">{r.seq}</span>
            <b className="home-ad-name">{r.name}</b>
            {statusSwitch(link, r)}
          </div>
          <a className="home-ad-url url-text" href={r.targetUrl} target="_blank" rel="noreferrer">
            {r.targetUrl}
          </a>
          <div className="home-ad-stats">
            <span>
              权重 <b>{r.weight}</b>
            </span>
            <span>
              限流 <b>{fmt(r.dailyLimit)}</b>
            </span>
            <span>
              日流 <b className="home-ad-today">{fmt(r.today)}</b>
            </span>
          </div>
          {r.note && <div className="home-ad-note">{r.note}</div>}
        </div>
      ))}
    </div>
  );

  return (
    <>
      <PageHead
        title="首页"
        crumb="在线广告单链接 · 实时流量总览"
        extra={<DatePicker value={date} onChange={(d) => d && setDate(d)} allowClear={false} />}
      />
      {(data?.links ?? [])
        .slice()
        .sort((a, b) => naturalCompare(a.name, b.name))
        .map((link) =>
          isMobile ? (
            <Card
              key={link.id}
              className="home-card-mobile"
              style={{ marginBottom: 14 }}
              title={link.name}
            >
              <div className="home-link-url url-text">{link.url}</div>
              {kpis(link)}
              {link.ads.length ? mobileList(link) : <Empty description="此广告单暂无广告" />}
            </Card>
          ) : (
            <Card
              key={link.id}
              style={{ marginBottom: 18 }}
              title={
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                  <span>{link.name}</span>
                  <span className="url-text">{link.url}</span>
                </div>
              }
              extra={kpis(link)}
            >
              {link.ads.length ? (
                <Table
                  rowKey="linkAdId"
                  size="small"
                  pagination={false}
                  columns={columns(link)}
                  dataSource={link.ads}
                  scroll={{ x: 'max-content' }}
                />
              ) : (
                <Empty description="此广告单暂无广告 · 前往「链接管理」添加" />
              )}
            </Card>
          ),
        )}
      {!isLoading && (data?.links?.length ?? 0) === 0 && (
        <Card>
          <Empty description="暂无在线广告单链接">
            <Tag color="purple">在「链接管理」上线链接后将在此展示</Tag>
          </Empty>
        </Card>
      )}
    </>
  );
}
