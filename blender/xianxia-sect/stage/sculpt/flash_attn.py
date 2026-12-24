"""Stands in for the flash-attn package on the box: the same calls, answered by PyTorch's own attention.

Building flash-attn there took more memory than the box gives. Only what Direct3D-S2 calls is here.
"""
import math

import torch
import torch.nn.functional as F


def _share(k, heads):
    """Repeat key/value heads when several query heads share one (last axes: H, C)."""
    return k if k.shape[-2] == heads else k.repeat_interleave(heads // k.shape[-2], dim=-2)


def _attend(q, k, v, mask=None):
    k, v = _share(k, q.shape[-2]), _share(v, q.shape[-2])
    out = F.scaled_dot_product_attention(q.transpose(1, 2), k.transpose(1, 2), v.transpose(1, 2), attn_mask=mask)
    return out.transpose(1, 2)


def flash_attn_func(q, k, v, **_):
    return _attend(q, k, v)


def flash_attn_kvpacked_func(q, kv, **_):
    return _attend(q, *kv.unbind(2))


def flash_attn_qkvpacked_func(qkv, **_):
    return _attend(*qkv.unbind(2))


def flash_attn_varlen_func(q, k, v, cu_q, cu_k, max_q, max_k, causal=False, return_attn_probs=False, **_):
    n = len(cu_q) - 1
    if n == 1:
        out = _attend(q[None], k[None], v[None])[0]
        if not return_attn_probs:
            return out
        # log-sum-exp of the scores, heads x queries, worked out in slices
        ks = _share(k, q.shape[1]).float().permute(1, 2, 0)
        qs = q.float().transpose(0, 1) / math.sqrt(q.shape[-1])
        lse = torch.cat([torch.logsumexp(s @ ks, -1) for s in qs.split(8192, 1)], 1)
        return out, lse, None
    assert not return_attn_probs
    qi, ki = _slots(cu_q, max_q), _slots(cu_k, max_k)
    pad = lambda x, i: torch.where((i >= 0)[..., None, None], x[i.clamp(min=0)], 0)
    out = torch.empty_like(q)
    step = max(1, 200_000_000 // (max_q * max_k * 4))
    for a in range(0, n, step):
        q_, k_ = qi[a:a + step], ki[a:a + step]
        mask = (k_ >= 0)[:, None, None, :].expand(-1, 1, max_q, -1)
        o = _attend(pad(q, q_), pad(k, k_), pad(v, k_), mask)
        use = q_ >= 0
        out[q_[use]] = o[use]
    return out


def _slots(cu, longest):
    cu = cu.long()
    i = torch.arange(longest, device=cu.device)[None] + cu[:-1, None]
    return torch.where(i < cu[1:, None], i, -1)


def flash_attn_varlen_qkvpacked_func(qkv, cu, longest, **_):
    q, k, v = qkv.unbind(1)
    return flash_attn_varlen_func(q, k, v, cu, cu, longest, longest)


def flash_attn_varlen_kvpacked_func(q, kv, cu_q, cu_k, max_q, max_k, **_):
    k, v = kv.unbind(1)
    return flash_attn_varlen_func(q, k, v, cu_q, cu_k, max_q, max_k)
