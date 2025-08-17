import React, { useState, useRef } from "react";
import {
  Box,
  Button,
  Center,
  Flex,
  Progress,
  Select,
  Text,
  VStack,
  Portal,
  createListCollection,
} from "@chakra-ui/react";
import { Toaster, toaster } from "./components/ui/toaster";
import { UploadIcon } from "./assets/icons";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

const formats = createListCollection({
  items: [
    { value: "epub", label: "EPUB (.epub)" },
    { value: "mobi", label: "MOBI (.mobi)" },
    { value: "azw3", label: "Kindle AZW3 (.azw3)" },
    { value: "pdf", label: "PDF (.pdf)" },
  ],
});

const MarkdownConverter = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [format, setFormat] = useState<string[]>(["epub"]);
  const [progress, setProgress] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [downloadLink, setDownloadLink] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle file select (click or drop)
  const handleFileSelect = (file: File) => {
    if (file && file.name.endsWith(".md")) {
      setSelectedFile(file);
      setDownloadLink(null); // Reset previous link
    } else {
      toaster.create({
        title: "Invalid file type",
        description: "Please select a Markdown (.md) file.",
        type: "error",
        duration: 3000,
      });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleConvert = async () => {
    if (!selectedFile) {
      toaster.create({
        title: "No file selected",
        description: "Please upload a Markdown file first.",
        type: "warning",
        duration: 3000,
      });
      return;
    }

    setIsConverting(true);
    setProgress(10);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("format", format[0]);

    try {
      const res = await fetch(`${API_BASE}/convert`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      const jobId = data.job_id;
      if (!jobId) throw new Error("Job ID not returned from server");

      const eventSource = new EventSource(`${API_BASE}/progress/${jobId}`);
      eventSource.onmessage = (e) => {
        const p = parseInt(e.data);
        setProgress(p);
        if (p >= 100) {
          eventSource.close();
          setIsConverting(false);
          setDownloadLink(`${API_BASE}/download/${jobId}`);
          toaster.create({
            title: "Conversion completed",
            description: "Click download to get your file",
            type: "success",
            duration: 3000,
          });
        }
      };
      eventSource.onerror = () => {
        toaster.create({
          title: "Error",
          description: "Connection lost to server",
          type: "error",
          duration: 3000,
        });
        eventSource.close();
      };
    } catch (err) {
      toaster.create({
        title: "Upload failed",
        description: String(err),
        type: "error",
        duration: 3000,
      });
      setIsConverting(false);
    }
  };

  return (
    <Center minH="100vh" minW="100vw" bg="gray.50">
      <Toaster />
      <Box
        w="full"
        maxW="600px"
        p={6}
        bg="white"
        boxShadow="md"
        borderRadius="lg"
      >
        <Text fontSize="2xl" fontWeight="bold" textAlign="center" mb={6}>
          Markdown Converter
        </Text>

        {/* Upload Area */}
        <Box
          border="2px dashed"
          borderColor="blue.300"
          borderRadius="md"
          p={6}
          textAlign="center"
          cursor="pointer"
          bg="blue.50"
          _hover={{ bg: "blue.100" }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <VStack gap={2}>
            <UploadIcon />
            <Text>
              {selectedFile
                ? `Selected: ${selectedFile.name}`
                : "Click or Drop your Markdown file here"}
            </Text>
          </VStack>
          <input
            type="file"
            accept=".md"
            ref={fileInputRef}
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files?.length) {
                handleFileSelect(e.target.files[0]);
              }
            }}
          />
        </Box>

        {/* Format Selection */}
        <Box mt={6}>
          <Text mb={2} fontWeight="semibold">
            Select Output Format
          </Text>
          <Select.Root
            collection={formats}
            value={format}
            onValueChange={(e) => setFormat(e.value)}
            bg="white"
          >
            <Select.HiddenSelect />
            <Select.Control>
              <Select.Trigger>
                <Select.ValueText placeholder="Select Output Format" />
              </Select.Trigger>
              <Select.IndicatorGroup>
                <Select.Indicator />
              </Select.IndicatorGroup>
            </Select.Control>
            <Portal>
              <Select.Positioner>
                <Select.Content>
                  {formats.items.map((format) => (
                    <Select.Item item={format} key={format.value}>
                      {format.label}
                      <Select.ItemIndicator />
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Positioner>
            </Portal>
          </Select.Root>
        </Box>

        {/* Convert Button */}
        <Flex justify="center" mt={6}>
          <Button
            disabled={isConverting}
            color="white"
            size="lg"
            rounded="md"
            bg="teal.500"
            _hover={{ bg: "teal.600" }}
            onClick={handleConvert}
          >
            Convert
          </Button>
        </Flex>

        {/* Progress Bar */}
        {isConverting && (
          <Box mt={6}>
            <Progress.Root
              value={progress}
              size="lg"
              colorPalette="blue"
              striped
              animated
            >
              <Progress.Track>
                <Progress.Range />
              </Progress.Track>
            </Progress.Root>
            <Text mt={2} fontSize="sm" textAlign="center">
              Converting... {progress}%
            </Text>
          </Box>
        )}

        {/* Download Link */}
        {downloadLink && (
          <Box mt={6} textAlign="center">
            <Text>
              <a
                href={downloadLink}
                style={{ color: "#3182ce", fontWeight: "bold" }}
              >
                Download Converted File
              </a>
            </Text>
          </Box>
        )}
      </Box>
    </Center>
  );
};

export default MarkdownConverter;
