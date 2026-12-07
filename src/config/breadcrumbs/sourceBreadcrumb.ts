import { createElement } from "react";
import { CloudDownload } from "lucide-react";

import { ROUTES } from "../../constants/route.constants";

interface SourceBreadcrumbItem {
  label: string;
  icon?: ReturnType<typeof createElement>;
  path?: string;
}

export function getSourceBreadcrumbs(
  pathname: string,
  locationState?: unknown,
): SourceBreadcrumbItem[] | null {
  const normalizedPath = pathname.replace(/\/+$/, "");

  const sourceRoot = {
    label: "Quản lý nguồn thông tin",
    icon: createElement(CloudDownload, {
      className: "breadcrumb-icon",
    }),
  };

  const templatePrefix = `${ROUTES.SOURCE_TEMPLATES}/`;
  if (normalizedPath === ROUTES.SOURCE_TEMPLATES) {
    return [sourceRoot, { label: "Bản mẫu" }];
  }

  if (normalizedPath.startsWith(templatePrefix)) {
    const segments = normalizedPath
      .slice(templatePrefix.length)
      .split("/")
      .filter(Boolean);

    let currentLabel: string | null = null;
    if (segments.length === 1) {
      currentLabel = segments[0] === "create" ? "Thêm mới" : "Xem chi tiết";
    } else if (segments.length === 2 && segments[1] === "edit") {
      currentLabel = "Cập nhật";
    }

    if (currentLabel) {
      return [
        sourceRoot,
        { label: "Bản mẫu", path: ROUTES.SOURCE_TEMPLATES },
        { label: currentLabel },
      ];
    }
  }

  const playlistPrefix = `${ROUTES.SOURCE_PLAYLISTS}/`;
  const playlistForm = (locationState as
    | { sourcePlaylistForm?: "create" | "edit" }
    | null
    | undefined)?.sourcePlaylistForm;

  if (normalizedPath === ROUTES.SOURCE_PLAYLISTS) {
    const formLabel =
      playlistForm === "create"
        ? "Thêm mới danh sách phát"
        : playlistForm === "edit"
          ? "Cập nhật danh sách phát"
          : null;

    return [
      sourceRoot,
      { label: "Danh sách phát", path: ROUTES.SOURCE_PLAYLISTS },
      ...(formLabel ? [{ label: formLabel }] : []),
    ];
  }

  if (normalizedPath.startsWith(playlistPrefix)) {
    const segments = normalizedPath
      .slice(playlistPrefix.length)
      .split("/")
      .filter(Boolean);

    if (segments.length === 1 && !["create", "edit"].includes(segments[0])) {
      return [
        sourceRoot,
        { label: "Danh sách phát", path: ROUTES.SOURCE_PLAYLISTS },
        { label: "Chi tiết danh sách phát" },
      ];
    }
  }

  if (normalizedPath === ROUTES.SOURCE_SHARED) {
    return [sourceRoot, { label: "Media được chia sẻ" }];
  }

  if (normalizedPath === ROUTES.SOURCE_MEDIA) {
    return [sourceRoot, { label: "Quản lý thông tin" }];
  }

  const mediaDetailPrefix = `${ROUTES.SOURCE_MEDIA}/`;

  if (!normalizedPath.startsWith(mediaDetailPrefix)) {
    return null;
  }

  const mediaId = normalizedPath.slice(mediaDetailPrefix.length);

  if (!mediaId || mediaId.includes("/")) {
    return null;
  }

  return [
    {
      ...sourceRoot,
    },
    {
      label: "Quản lý thông tin",
      path: ROUTES.SOURCE_MEDIA,
    },
    {
      label: "Chi tiết media file",
    },
  ];
}
