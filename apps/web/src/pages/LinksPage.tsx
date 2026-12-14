import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  type TableColumnsType,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead';
import EditableText from '../components/EditableText';
import {
  createLink,
  deleteLink,
  getLink,
  listLinks,
  listTrackers,
  setLinkStatus,
  updateLink,
} from '../api/endpoints';
import { ApiError } from '../api/client';
import { useDebounce, useIsMobile } from '../hooks';
import { useReadOnly } from '../auth';
import { naturalCompare } from '../utils/sort';
import type { LinkRow } from '../types';

export default function LinksPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const readOnly = useReadOnly();
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [keyword, setKeyword] = useState('');
  const deb = useDebounce(keyword);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form] = Form.useForm();

  const { data, isFetching } = useQuery({
    queryKey: ['links', page, pageSize, deb],
    queryFn: () => listLinks({ page, pageSize, keyword: deb || undefined }),
  });

  const openCreate = () => {
    setEditingId(null);
    form.resetFields();
    setShowForm(true);
  };
  const openEdit = async (row: LinkRow) => {
    setEditingId(row.id);
    setShowForm(true);
    form.resetFields();
    try {
      const detail = await getLink(row.id); // cần trackerIds hiện tại để prefill
      form.setFieldsValue({
        name: detail.name,
        description: detail.description,
        note: detail.note,
        trackerIds: detail.trackers.map((t) => t.id),
      });
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : '加载失败');
    }
  };

  const trackerOpts = useQuery({
    queryKey: ['trackers-all'],
    queryFn: () => listTrackers({ page: 1, pageSize: 1000 }),
    enabled: showForm,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['links'] });

  const save = useMutation({
    mutationFn: (v: { name: string; shortCode?: string; description?: string; note?: string; trackerIds?: string[] }) =>
      editingId
        ? updateLink(editingId, {
            name: v.name,
            description: v.description,
            note: v.note,
            trackerIds: v.trackerIds ?? [],
          })
        : createLink(v),
    onSuccess: () => {
      message.success(editingId ? '链接已更新' : '链接已创建');
      setShowForm(false);
      setEditingId(null);
      form.resetFields();
      invalidate();
    },
    onError: (e) => message.error(e instanceof ApiError ? e.message : '保存失败'),
  });

  const toggle = useMutation({
    mutationFn: (v: { id: string; status: boolean }) => setLinkStatus(v.id, v.status),
    onSuccess: () => invalidate(),
    onError: (e) => message.error(e instanceof ApiError ? e.message : '操作失败'),
  });

  const saveNote = useMutation({
    mutationFn: (v: { id: string; note: string }) => updateLink(v.id, { note: v.note }),
    onSuccess: () => {
      message.success('备注已保存');
      invalidate();
    },
    onError: (e) => message.error(e instanceof ApiError ? e.message : '保存失败'),
  });

  const remove = useMutation({
    mutationFn: deleteLink,
    onSuccess: () => {
      message.success('链接已删除');
      invalidate();
    },
    onError: (e) => message.error(e instanceof ApiError ? e.message : '删除失败'),
  });

  const columns: TableColumnsType<LinkRow> = [
    { title: '序列', width: 60, align: 'center', render: (_: unknown, __: LinkRow, i: number) => (page - 1) * pageSize + i + 1 },
    {
      title: '名称',
      dataIndex: 'name',
      sorter: (a: LinkRow, b: LinkRow) => naturalCompare(a.name, b.name),
      defaultSortOrder: 'ascend',
      sortDirections: ['ascend', 'descend'],
      render: (v: string, r: LinkRow) => (
        <a onClick={() => nav(`/links/${r.id}`)} style={{ fontWeight: 600 }}>
          {v}
        </a>
      ),
    },
    { title: '描述', dataIndex: 'description' },
    {
      title: '广告数',
      dataIndex: 'adCount',
      width: 90,
      align: 'center' as const,
      render: (v: number, r: LinkRow) => (
        <Tag
          color={v ? 'green' : 'default'}
          style={{ cursor: 'pointer' }}
          onClick={() => nav(`/links/${r.id}`)}
        >
          {v}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      align: 'center' as const,
      render: (v: boolean, r: LinkRow) => (
        <Switch
          size="small"
          checked={v}
          disabled={readOnly}
          onChange={(c) => toggle.mutate({ id: r.id, status: c })}
        />
      ),
    },
    {
      title: readOnly ? '备注' : '备注（点击编辑·回车生效）',
      dataIndex: 'note',
      render: (v: string, r: LinkRow) => (
        <EditableText value={v} onSave={(note) => saveNote.mutate({ id: r.id, note })} width={160} />
      ),
    },
    {
      title: '编辑',
      width: 150,
      align: 'center' as const,
      render: (_: unknown, r: LinkRow) => (
        <Space size={6}>
          <Button size="small" onClick={() => openEdit(r)}>
            修改
          </Button>
          {deleteButton(r)}
        </Space>
      ),
    },
  ];

  const pagination = {
    current: page,
    pageSize,
    total: data?.total ?? 0,
    showSizeChanger: true,
    onChange: (p: number, ps: number) => {
      setPage(p);
      setPageSize(ps);
    },
  };

  const deleteButton = (r: LinkRow) => (
    <Popconfirm title={`确认删除链接 ${r.name}？`} disabled={r.adCount > 0} onConfirm={() => remove.mutate(r.id)}>
      <Button danger size="small" disabled={r.adCount > 0} title={r.adCount > 0 ? '仅可删除不包含广告的链接' : ''}>
        删除
      </Button>
    </Popconfirm>
  );

  /** Điện thoại: mỗi link là một khối dọc (tên + công tắc, mô tả, số quảng cáo, ghi chú, nút) — không cuộn ngang. */
  const mobileList = () => {
    const items = (data?.items ?? []).slice().sort((a, b) => naturalCompare(a.name, b.name));
    return (
      <Spin spinning={isFetching}>
        {items.length ? (
          <div className="m-list">
            {items.map((r, i) => (
              <div key={r.id} className="m-item">
                <div className="m-item-top">
                  <span className="m-item-seq">{(page - 1) * pageSize + i + 1}</span>
                  <a className="m-item-name" onClick={() => nav(`/links/${r.id}`)}>
                    {r.name}
                  </a>
                  <Switch
                    size="small"
                    checked={r.status}
                    disabled={readOnly}
                    onChange={(c) => toggle.mutate({ id: r.id, status: c })}
                  />
                </div>
                {r.description && <div className="m-item-sub">{r.description}</div>}
                <div className="m-item-row">
                  <span>
                    广告数{' '}
                    <Tag
                      color={r.adCount ? 'green' : 'default'}
                      style={{ cursor: 'pointer', marginInlineEnd: 0 }}
                      onClick={() => nav(`/links/${r.id}`)}
                    >
                      {r.adCount}
                    </Tag>
                  </span>
                  <span className="m-item-note">
                    备注 <EditableText value={r.note} onSave={(note) => saveNote.mutate({ id: r.id, note })} width={150} />
                  </span>
                </div>
                <div className="m-item-actions">
                  <Button size="small" type="primary" ghost onClick={() => nav(`/links/${r.id}`)}>
                    广告单
                  </Button>
                  {!readOnly && (
                    <>
                      <Button size="small" onClick={() => openEdit(r)}>
                        修改
                      </Button>
                      {deleteButton(r)}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          !isFetching && <Empty />
        )}
        <Pagination {...pagination} size="small" simple style={{ marginTop: 12, textAlign: 'center' }} />
      </Spin>
    );
  };

  return (
    <>
      <PageHead
        title="链接管理"
        crumb="广告单链接的创建、上下线与编辑"
        extra={
          <Space wrap>
            <Input.Search
              placeholder="链接名称 / 描述 / 备注"
              allowClear
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              style={{ width: isMobile ? 'calc(100vw - 140px)' : 240 }}
            />
            {!readOnly && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                新建链接
              </Button>
            )}
          </Space>
        }
      />
      <Card className={isMobile ? 'm-card' : undefined}>
        {isMobile ? (
          mobileList()
        ) : (
          <Table
            rowKey="id"
            size="middle"
            loading={isFetching}
            columns={readOnly ? columns.filter((c) => c.title !== '编辑') : columns}
            dataSource={data?.items ?? []}
            scroll={{ x: 'max-content' }}
            pagination={pagination}
          />
        )}
      </Card>

      <Modal
        title={editingId ? '编辑链接' : '新建链接'}
        open={showForm}
        onCancel={() => {
          setShowForm(false);
          setEditingId(null);
        }}
        onOk={() => form.submit()}
        okText="提交"
        cancelText="取消"
        confirmLoading={save.isPending}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)} style={{ marginTop: 12 }}>
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入链接名称' }]}>
            <Input placeholder="如 11-02-03" />
          </Form.Item>
          {!editingId && (
            <Form.Item
              name="shortCode"
              label="链接地址（URL 后缀 · 可选，留空自动生成）"
              normalize={(v?: string) => v?.trim().toLowerCase()}
              rules={[
                {
                  pattern: /^[a-z0-9-]{3,40}$/,
                  message: '仅可包含小写字母、数字、连字符，长度 3-40',
                },
              ]}
              extra="完整地址为 域名 + /main/link/ + 此后缀，将同步显示在首页与数据查询"
            >
              <Input addonBefore=".../main/link/" placeholder="如 weather-vn" />
            </Form.Item>
          )}
          <Form.Item name="trackerIds" label="选择统计（非必选 · 可多选 · 可重新选择）">
            <Select
              mode="multiple"
              allowClear
              placeholder="从统计管理中选择…"
              loading={trackerOpts.isFetching}
              options={(trackerOpts.data?.items ?? []).map((t) => ({
                value: t.id,
                label: `${t.name} · ${t.description}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input placeholder="如 android-天气" />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input placeholder="如 1000-541-238" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
